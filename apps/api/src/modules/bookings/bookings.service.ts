import { Injectable } from '@nestjs/common';
import {
  type Booking,
  type CreateBookingInput,
  ErrorCode,
  HOLD_EXTENSION_MINUTES,
  type ListMyBookingsQuery,
  type ListVenueBookingsQuery,
  type Page,
  SEAT_LOCK_MINUTES,
  SeatState,
  type TicketScanResult,
  type VenueBooking,
} from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { isUniqueViolation } from '../../common/db-errors';
import { AppException } from '../../common/exceptions/app.exception';
import { pageTake, toPage } from '../../common/pagination';
import { uuidv7 } from '../../common/uuid7';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { compareSeats } from '../schedules/schedule.mapper';
import { bookableScheduleWhere, scheduleNotFound } from '../schedules/schedules.service';
import { manageableVenue } from '../schedules/venue-access';
import { effectiveRefundPolicy } from '../venues/venue.mapper';
import { bookingSelect, toBooking, toVenueBooking, venueBookingSelect } from './booking.mapper';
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly locks: SeatLockService,
    private readonly holds: BookingHoldsService,
    private readonly events: SeatEventsService,
    private readonly signer: TicketSignerService,
    private readonly notifications: NotificationsService,
  ) {}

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
        venue: { select: { commissionRateBps: true, refundPolicy: true } },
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
        // The schedule row is locked now, so a venue blocking seats commits before or after this check, never during.
        if ((await tx.seat.count({ where: { id: { in: seatIds }, status: 'BLOCKED' } })) > 0) throw seatTaken();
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
            refundPolicy: effectiveRefundPolicy(schedule.venue.refundPolicy), // the rules the customer accepts now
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
   * Inside the payment transaction: PENDING -> CONFIRMED with a fresh QR token. Also confirms a hold whose time ran
   * out but was not swept yet (its seats are still reserved in the DB). False when the hold already ended: the
   * caller refunds.
   */
  async confirmPaid(tx: Prisma.TransactionClient, bookingId: string): Promise<boolean> {
    const { count } = await tx.booking.updateMany({
      where: { id: bookingId, bookingStatus: 'PENDING' },
      data: { bookingStatus: 'CONFIRMED', paymentStatus: 'SUCCEEDED', qrToken: this.signer.sign(bookingId) },
    });
    return count === 1;
  }

  /** After commit: free the Redis locks, paint the seats BOOKED, tell the customer. */
  async announceConfirmed(bookingId: string): Promise<void> {
    const owner = await this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { userId: true } });
    const booking = await this.get(owner.userId, bookingId);
    const seatIds = booking.seats.map((s) => s.seatId);
    await this.locks.release(seatIds, bookingId);
    await this.events.publish(booking.scheduleId, seatIds.map((seatId) => ({ seatId, state: SeatState.BOOKED })));
    await this.notifications.notify([owner.userId], {
      type: 'BOOKING_CONFIRMED',
      title: 'Booking confirmed',
      body: `${booking.title} at ${booking.venueName}: ${booking.seats.map((s) => s.identifier).join(', ')}`,
      data: { screen: 'booking', bookingId },
    });
  }

  /**
   * Gives a PENDING hold HOLD_EXTENSION_MINUTES more, once (product rule: the payment provider is down).
   * Compare-and-set on expires_at, so concurrent calls extend at most once. Returns the new expiry or null.
   */
  async extendHold(bookingId: string): Promise<Date | null> {
    const b = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { bookingStatus: true, expiresAt: true, createdAt: true, seats: { where: { isActive: true }, select: { seatId: true } } },
    });
    const now = Date.now();
    if (!b || b.bookingStatus !== 'PENDING' || !b.expiresAt || b.expiresAt.getTime() <= now) return null;
    if (b.expiresAt.getTime() > b.createdAt.getTime() + LOCK_MS + 60_000) return null; // already extended
    const expiresAt = new Date(b.expiresAt.getTime() + HOLD_EXTENSION_MINUTES * 60_000);
    const { count } = await this.prisma.booking.updateMany({
      where: { id: bookingId, bookingStatus: 'PENDING', expiresAt: b.expiresAt },
      data: { expiresAt },
    });
    if (count === 0) return null;
    await this.locks.extend(b.seats.map((s) => s.seatId), bookingId, expiresAt.getTime() - now);
    return expiresAt;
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

  /** The venue's bookings, newest first; holds and expired bookings only when asked for by status. */
  async listForVenue(venueId: string, auth: AuthUser, query: ListVenueBookingsQuery): Promise<Page<VenueBooking>> {
    await manageableVenue(this.prisma, venueId, auth);
    const rows = await this.prisma.booking.findMany({
      where: {
        venueId,
        scheduleId: query.scheduleId ?? { not: null },
        bookingStatus: query.status ?? { in: ['CONFIRMED', 'COMPLETED', 'CANCELLED'] },
        ...(query.cursor ? { id: { lt: query.cursor } } : {}),
      },
      orderBy: { id: 'desc' },
      take: pageTake(query.limit),
      select: venueBookingSelect,
    });
    return toPage(rows, query.limit, toVenueBooking);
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
