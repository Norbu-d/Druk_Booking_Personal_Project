import { Injectable, Logger } from '@nestjs/common';
import { SeatState } from '@druk/shared';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SeatEventsService } from './seat-events.service';
import { SeatLockService } from './seat-lock.service';

type Tx = Prisma.TransactionClient;

export interface ReleasedHold {
  bookingId: string;
  scheduleId: string | null;
  seatIds: string[];
}

/**
 * Ends PENDING holds: status flip (conditional, so it cannot race a confirm), seats freed for the partial unique
 * index, capacity returned to the schedule. Used by the expiry sweep, by booking create (stale holds on the wanted
 * seats) and by cancel.
 */
@Injectable()
export class BookingHoldsService {
  private readonly logger = new Logger(BookingHoldsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly locks: SeatLockService,
    private readonly events: SeatEventsService,
  ) {}

  /**
   * Releases one booking's seats inside tx. overdueOnly: only a PENDING hold whose window has passed (expiry);
   * from CONFIRMED: a paid booking being cancelled (the caller records the refund in the same tx).
   */
  async release(
    tx: Tx,
    bookingId: string,
    to: 'EXPIRED' | 'CANCELLED',
    overdueOnly: boolean,
    from: 'PENDING' | 'CONFIRMED' = 'PENDING',
  ): Promise<ReleasedHold | null> {
    const now = new Date();
    const { count } = await tx.booking.updateMany({
      where: { id: bookingId, bookingStatus: from, ...(overdueOnly ? { expiresAt: { lte: now } } : {}) },
      data: { bookingStatus: to, ...(to === 'CANCELLED' ? { cancelledAt: now } : {}) },
    });
    if (count === 0) return null;
    const seats = await tx.bookingSeat.findMany({ where: { bookingId, isActive: true }, select: { seatId: true } });
    await tx.bookingSeat.updateMany({ where: { bookingId, isActive: true }, data: { isActive: false } });
    const { scheduleId } = await tx.booking.findUniqueOrThrow({ where: { id: bookingId }, select: { scheduleId: true } });
    if (scheduleId && seats.length > 0) {
      await tx.schedule.update({ where: { id: scheduleId }, data: { availableCount: { increment: seats.length } } });
    }
    return { bookingId, scheduleId, seatIds: seats.map((s) => s.seatId) };
  }

  /** Expires overdue holds on these seats (inside the caller's transaction), so a late sweep never blocks a booking. */
  async expireStaleForSeats(tx: Tx, seatIds: string[]): Promise<ReleasedHold[]> {
    const stale = await tx.booking.findMany({
      where: { bookingStatus: 'PENDING', expiresAt: { lte: new Date() }, seats: { some: { seatId: { in: seatIds }, isActive: true } } },
      select: { id: true },
    });
    const released: ReleasedHold[] = [];
    for (const { id } of stale) {
      const r = await this.release(tx, id, 'EXPIRED', true);
      if (r) released.push(r);
    }
    return released;
  }

  /** After commit: drop Redis locks and tell seat maps the seats are free again. */
  async announceFreed(released: ReleasedHold[]): Promise<void> {
    for (const r of released) {
      await this.locks.release(r.seatIds, r.bookingId);
      if (r.scheduleId) await this.events.publish(r.scheduleId, r.seatIds.map((seatId) => ({ seatId, state: SeatState.AVAILABLE })));
    }
  }

  /** Expires overdue holds in small transactions. Runs every 30 s from the bookings queue; returns how many ended. */
  async sweep(batch = 200): Promise<number> {
    const due = await this.prisma.booking.findMany({
      where: { bookingStatus: 'PENDING', expiresAt: { lte: new Date() } },
      orderBy: { expiresAt: 'asc' },
      take: batch,
      select: { id: true },
    });
    let n = 0;
    for (const { id } of due) {
      const r = await this.prisma.$transaction((tx) => this.release(tx, id, 'EXPIRED', true));
      if (!r) continue;
      n++;
      await this.announceFreed([r]);
    }
    if (n > 0) this.logger.log({ expired: n }, 'expired booking holds');
    return n;
  }
}
