import { Injectable } from '@nestjs/common';
import { type Booking, ErrorCode, refundFor, type Schedule, SeatState } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { BookingHoldsService, type ReleasedHold } from '../bookings/booking-holds.service';
import { BookingsService } from '../bookings/bookings.service';
import { SeatEventsService } from '../bookings/seat-events.service';
import { NotificationsService } from '../notifications/notifications.service';
import { scheduleSelect, toSchedule } from '../schedules/schedule.mapper';
import { scheduleNotFound } from '../schedules/schedules.service';
import { manageableVenue } from '../schedules/venue-access';
import { effectiveRefundPolicy } from '../venues/venue.mapper';
import { PaymentsService } from './payments.service';

const money = (minor: number, currency: string) => `${currency === 'BTN' ? 'Nu' : currency} ${(minor / 100).toFixed(2)}`;
const TX = { timeout: 30_000 }; // a schedule cancel touches every booking of a showtime

/**
 * Cancellations that may move money. Pattern everywhere: one transaction frees the seats and records the refund
 * amount on the payment; after commit the refund is sent (PaymentsService.executeRefund, retried by reconcile).
 */
@Injectable()
export class CancellationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly holds: BookingHoldsService,
    private readonly events: SeatEventsService,
    private readonly payments: PaymentsService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Customer cancels. A hold (PENDING) just ends. A paid booking can be cancelled until its start, unscanned,
   * with the refund its own policy snapshot gives for the time left (possibly nothing).
   */
  async cancelBooking(userId: string, bookingId: string): Promise<Booking> {
    const b = await this.prisma.booking.findFirst({
      where: { id: bookingId, userId, scheduleId: { not: null } },
      select: { bookingStatus: true, qrUsedAt: true, totalAmount: true, currency: true, refundPolicy: true, schedule: { select: { startTime: true } } },
    });
    if (!b?.schedule) throw new AppException(404, ErrorCode.BOOKING_NOT_FOUND, 'Booking not found');

    if (b.bookingStatus === 'PENDING') {
      const released = await this.prisma.$transaction((tx) => this.holds.release(tx, bookingId, 'CANCELLED', false));
      if (!released) throw invalidState('no longer pending');
      await this.holds.announceFreed([released]);
      return this.bookings.get(userId, bookingId);
    }
    if (b.bookingStatus !== 'CONFIRMED') throw invalidState(b.bookingStatus.toLowerCase());
    if (b.qrUsedAt) throw invalidState('already used at the venue');
    const msBefore = b.schedule.startTime.getTime() - Date.now();
    if (msBefore <= 0) throw invalidState('already started');

    const refund = refundFor(effectiveRefundPolicy(b.refundPolicy), b.totalAmount, msBefore);
    const result = await this.prisma.$transaction(async (tx) => {
      const released = await this.holds.release(tx, bookingId, 'CANCELLED', false, 'CONFIRMED');
      if (!released) return null;
      const paymentId = await this.recordRefund(tx, bookingId, refund);
      return { released, paymentId };
    });
    if (!result) throw invalidState('changed meanwhile; reload it');

    await this.announceCancelled([result.released]);
    await this.notifications.notify([userId], {
      type: 'CANCELLATION',
      title: 'Booking cancelled',
      body: refund > 0 ? `${money(refund, b.currency)} is on its way back to you.` : 'No refund applies this close to the start.',
      data: { screen: 'booking', bookingId },
    });
    if (result.paymentId) await this.payments.executeRefund(result.paymentId);
    return this.bookings.get(userId, bookingId);
  }

  /** Venue cancels a showtime or slot before it ends: holds end, every paid booking is refunded in full. */
  async cancelSchedule(venueId: string, auth: AuthUser, scheduleId: string): Promise<Schedule> {
    await manageableVenue(this.prisma, venueId, auth);
    const outcome = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.schedule.updateMany({
        where: { id: scheduleId, venueId, deletedAt: null, status: { in: ['UPCOMING', 'ACTIVE'] }, endTime: { gt: new Date() } },
        data: { status: 'CANCELLED' },
      });
      if (count === 0) return null;
      const live = await tx.booking.findMany({
        where: { scheduleId, bookingStatus: { in: ['PENDING', 'CONFIRMED'] } },
        select: { id: true, userId: true, bookingStatus: true, totalAmount: true, currency: true },
      });
      const holds: ReleasedHold[] = [];
      const paid: { released: ReleasedHold; userId: string; paymentId: string | null; amount: number; currency: string }[] = [];
      for (const b of live) {
        if (b.bookingStatus === 'PENDING') {
          const r = await this.holds.release(tx, b.id, 'CANCELLED', false);
          if (r) holds.push(r);
        } else {
          const r = await this.holds.release(tx, b.id, 'CANCELLED', false, 'CONFIRMED');
          if (r) paid.push({ released: r, userId: b.userId, paymentId: await this.recordRefund(tx, b.id, b.totalAmount), amount: b.totalAmount, currency: b.currency });
        }
      }
      return { holds, paid };
    }, TX);

    if (!outcome) {
      const row = await this.prisma.schedule.findFirst({ where: { id: scheduleId, venueId, deletedAt: null }, select: { id: true } });
      if (!row) throw scheduleNotFound();
      throw new AppException(409, ErrorCode.SCHEDULE_NOT_BOOKABLE, 'The schedule is already cancelled or over');
    }
    await this.holds.announceFreed(outcome.holds);
    await this.announceCancelled(outcome.paid.map((p) => p.released));
    const schedule = await this.prisma.schedule.findUniqueOrThrow({ where: { id: scheduleId }, select: scheduleSelect });
    for (const p of outcome.paid) {
      await this.notifications.notify([p.userId], {
        type: 'CANCELLATION',
        title: 'Cancelled by the venue',
        body: `${schedule.title} on ${schedule.startTime.toISOString().slice(0, 10)} was cancelled. ${money(p.amount, p.currency)} is on its way back to you.`,
        data: { screen: 'booking', bookingId: p.released.bookingId },
      });
      if (p.paymentId) await this.payments.executeRefund(p.paymentId);
    }
    return toSchedule(schedule);
  }

  /** Records the refund on the booking's settled payment (inside tx). Returns the payment id when money goes back. */
  private async recordRefund(tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0], bookingId: string, amount: number): Promise<string | null> {
    const payment = await tx.payment.findFirst({
      where: { bookingId, status: 'SUCCEEDED', refundAmount: 0 },
      orderBy: { paidAt: 'desc' },
      select: { id: true, amount: true },
    });
    if (!payment || amount <= 0) return null;
    await tx.payment.update({ where: { id: payment.id }, data: { refundAmount: Math.min(amount, payment.amount) } });
    await tx.booking.update({ where: { id: bookingId }, data: { paymentStatus: 'REFUNDED' } });
    return payment.id;
  }

  /** Seats of cancelled paid bookings are free again: tell the seat maps (no Redis locks exist after payment). */
  private async announceCancelled(released: ReleasedHold[]): Promise<void> {
    for (const r of released) {
      if (r.scheduleId) await this.events.publish(r.scheduleId, r.seatIds.map((seatId) => ({ seatId, state: SeatState.AVAILABLE })));
    }
  }
}

const invalidState = (why: string) => new AppException(409, ErrorCode.BOOKING_INVALID_STATE, `This booking cannot be cancelled: ${why}`);
