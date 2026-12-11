import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type Booking,
  type CreateBookingInput,
  ErrorCode,
  type ListMyBookingsQuery,
  type Page,
  SEAT_LOCK_MINUTES,
  SeatState,
  type TicketScanResult,
} from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { isUniqueViolation } from '../../common/db-errors';
import { AppException } from '../../common/exceptions/app.exception';
import { pageTake, toPage } from '../../common/pagination';
import { uuidv7 } from '../../common/uuid7';
import type { Env } from '../../config/env.schema';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { compareSeats } from '../schedules/schedule.mapper';
import { bookableScheduleWhere, scheduleNotFound } from '../schedules/schedules.service';
import { manageableVenue } from '../schedules/venue-access';
import { bookingSelect, toBooking } from './booking.mapper';
import { BookingHoldsService, type ReleasedHold } from './booking-holds.service';
import { splitAmount } from './fees';
import { SeatEventsService } from './seat-events.service';
import { SeatLockService } from './seat-lock.service';
import { TicketSignerService } from './ticket-signer.service';

const LOCK_MS = SEAT_LOCK_MINUTES * 60_000;
const seatTaken = () => new AppException(409, ErrorCode.SEAT_LOCKED, 'Just taken: one or more seats are held or booked by someone else');
const bookingNotFound = () => new AppException(404, ErrorCode.BOOKING_NOT_FOUND, 'Booking not found');
const ticketInvalid = () => new AppException(404, ErrorCode.TICKET_INVALID, 'Not a valid ticket for this venue');

@Injectable()
export class BookingsService {
  private readonly mockPayments: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly locks: SeatLockService,
    private readonly holds: BookingHoldsService,
    private readonly events: SeatEventsService,
    private readonly signer: TicketSignerService,
    private readonly notifications: NotificationsService,
    config: ConfigService<Env, true>,
  ) {
    this.mockPayments = config.get('MOCK_PAYMENTS', { infer: true });
  }

  /**
   * Holds seats for SEAT_LOCK_MINUTES as a PENDING booking. Redis lock first (cheap rejection under contention),
   * then one transaction: expire stale holds on these seats, take capacity with a conditional UPDATE, insert the
   * booking. The partial unique index on booking_seats is the final guard if Redis was down or flushed.
   */
  async create(userId: string, input: CreateBookingInput): Promise<Booking> {
    const now = new Date();
    const schedule = await this.prisma.schedule.findFirst({
      where: { id: input.scheduleId, ...bookableScheduleWhere },
      select: {
        id: true,
        venueId: true,
        startTime: true,
        currency: true,
        venue: { select: { commissionRateBps: true } },
        seats: { where: { id: { in: input.seatIds } }, select: { id: true, price: true } },
      },
    });
    if (!schedule) throw scheduleNotFound();
    if (schedule.startTime <= now) throw new AppException(409, ErrorCode.SCHEDULE_NOT_BOOKABLE, 'This showtime or slot has already started');
    if (schedule.seats.length !== input.seatIds.length) throw new AppException(400, ErrorCode.SEAT_NOT_FOUND, 'Unknown seat for this schedule');

    const seatIds = schedule.seats.map((s) => s.id);
    const bookingId = uuidv7();
    if (!(await this.locks.acquire(seatIds, bookingId, LOCK_MS))) throw seatTaken();

    const total = schedule.seats.reduce((sum, s) => sum + s.price, 0);
    const split = splitAmount(total, schedule.venue.commissionRateBps);
    let freed: ReleasedHold[];
    try {
      freed = await this.prisma.$transaction(async (tx) => {
        const stale = await this.holds.expireStaleForSeats(tx, seatIds);
        const { count } = await tx.schedule.updateMany({
          where: { id: schedule.id, ...bookableScheduleWhere, startTime: { gt: now }, availableCount: { gte: seatIds.length } },
          data: { availableCount: { decrement: seatIds.length } },
        });
        if (count === 0) throw seatTaken();
        await tx.booking.create({
          data: {
            id: bookingId,
            userId,
            venueId: schedule.venueId,
            scheduleId: schedule.id,
            quantity: seatIds.length,
            totalAmount: total,
            ...split,
            currency: schedule.currency,
            expiresAt: new Date(Date.now() + LOCK_MS),
            seats: { create: schedule.seats.map((s) => ({ seatId: s.id, price: s.price })) },
          },
        });
        return stale;
      });
    } catch (e) {
      await this.locks.release(seatIds, bookingId);
      if (isUniqueViolation(e)) throw seatTaken();
      throw e;
    }
    await this.holds.announceFreed(freed);
    await this.events.publish(schedule.id, seatIds.map((seatId) => ({ seatId, state: SeatState.LOCKED })));
    return this.get(userId, bookingId);
  }

  /**
   * Completes a hold. Until Phase 4 this is the mock payment (MOCK_PAYMENTS); the payment webhook will call the
   * same transition. Conditional UPDATE: only a PENDING booking whose hold has not run out can be confirmed.
   */
  async confirm(userId: string, bookingId: string): Promise<Booking> {
    if (!this.mockPayments) throw new AppException(403, ErrorCode.FORBIDDEN, 'Online payment is not available yet');
    const now = new Date();
    const qrToken = this.signer.sign(bookingId);
    const confirmed = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.booking.updateMany({
        where: { id: bookingId, userId, bookingStatus: 'PENDING', expiresAt: { gt: now } },
        data: { bookingStatus: 'CONFIRMED', paymentStatus: 'SUCCEEDED', qrToken },
      });
      if (count === 0) return null;
      const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { totalAmount: true, currency: true } });
      await tx.payment.create({ data: { bookingId, userId, amount: b.totalAmount, currency: b.currency, method: 'MOCK', status: 'SUCCEEDED', paidAt: now } });
      return true;
    });

    const booking = await this.get(userId, bookingId);
    if (!confirmed) {
      const overdue = booking.bookingStatus === 'EXPIRED' || (booking.bookingStatus === 'PENDING' && booking.expiresAt !== null && new Date(booking.expiresAt) <= now);
      if (overdue) throw new AppException(409, ErrorCode.BOOKING_EXPIRED, 'The hold ran out; choose your seats again');
      throw new AppException(409, ErrorCode.BOOKING_INVALID_STATE, `The booking is ${booking.bookingStatus.toLowerCase()}`);
    }
    const seatIds = booking.seats.map((s) => s.seatId);
    await this.locks.release(seatIds, bookingId);
    await this.events.publish(booking.scheduleId, seatIds.map((seatId) => ({ seatId, state: SeatState.BOOKED })));
    await this.notifications.notify([userId], {
      type: 'BOOKING_CONFIRMED',
      title: 'Booking confirmed',
      body: `${booking.title} at ${booking.venueName}: ${booking.seats.map((s) => s.identifier).join(', ')}`,
      data: { screen: 'booking', bookingId },
    });
    return booking;
  }

  /** Cancels a hold (PENDING). Paid bookings are cancelled with refunds in Phase 4. */
  async cancel(userId: string, bookingId: string): Promise<Booking> {
    const owned = await this.prisma.booking.findFirst({ where: { id: bookingId, userId }, select: { id: true } });
    if (!owned) throw bookingNotFound();
    const released = await this.prisma.$transaction((tx) => this.holds.release(tx, bookingId, 'CANCELLED', false));
    if (!released) {
      const b = await this.get(userId, bookingId);
      throw new AppException(409, ErrorCode.BOOKING_INVALID_STATE, `A ${b.bookingStatus.toLowerCase()} booking cannot be cancelled here`);
    }
    await this.holds.announceFreed([released]);
    return this.get(userId, bookingId);
  }

  async get(userId: string, bookingId: string): Promise<Booking> {
    const row = await this.prisma.booking.findFirst({ where: { id: bookingId, userId, scheduleId: { not: null } }, select: bookingSelect });
    if (!row) throw bookingNotFound();
    return toBooking(row);
  }

  /** Newest first. */
  async listMine(userId: string, query: ListMyBookingsQuery): Promise<Page<Booking>> {
    const rows = await this.prisma.booking.findMany({
      where: {
        userId,
        scheduleId: { not: null },
        ...(query.status ? { bookingStatus: query.status } : {}),
        ...(query.cursor ? { id: { lt: query.cursor } } : {}),
      },
      orderBy: { id: 'desc' },
      take: pageTake(query.limit),
      select: bookingSelect,
    });
    return toPage(rows, query.limit, toBooking);
  }

  /**
   * Venue staff scan a QR ticket. Signature first (forgeries never reach the DB), then one conditional UPDATE:
   * this venue, confirmed, not used, schedule not over. Two scanners at once: exactly one succeeds.
   */
  async scan(auth: AuthUser, token: string): Promise<TicketScanResult> {
    if (!auth.venueId) throw new AppException(403, ErrorCode.FORBIDDEN, 'Only venue staff can scan tickets');
    await manageableVenue(this.prisma, auth.venueId, auth);
    const bookingId = this.signer.verify(token);
    if (!bookingId) throw ticketInvalid();

    const now = new Date();
    const { count } = await this.prisma.booking.updateMany({
      where: { id: bookingId, qrToken: token, venueId: auth.venueId, bookingStatus: 'CONFIRMED', qrUsedAt: null, schedule: { endTime: { gt: now } } },
      data: { qrUsedAt: now },
    });
    const b = await this.prisma.booking.findFirst({
      where: { id: bookingId, qrToken: token, venueId: auth.venueId },
      select: {
        bookingStatus: true,
        qrUsedAt: true,
        user: { select: { fullName: true } },
        schedule: { select: { title: true, startTime: true } },
        seats: { select: { seat: { select: { identifier: true } } } },
      },
    });
    if (!b?.schedule) throw ticketInvalid();
    if (count === 0) {
      if (b.qrUsedAt) throw new AppException(409, ErrorCode.TICKET_ALREADY_USED, `Already scanned at ${b.qrUsedAt.toISOString()}`);
      if (b.bookingStatus !== 'CONFIRMED') throw new AppException(409, ErrorCode.TICKET_INVALID, `The booking is ${b.bookingStatus.toLowerCase()}`);
      throw new AppException(409, ErrorCode.TICKET_NOT_VALID_NOW, 'This showtime or slot has ended');
    }
    return {
      bookingId,
      title: b.schedule.title,
      startTime: b.schedule.startTime.toISOString(),
      seats: b.seats.map((s) => ({ identifier: s.seat.identifier })).sort(compareSeats).map((s) => s.identifier),
      customerName: b.user.fullName,
      scannedAt: now.toISOString(),
    };
  }
}
