import { Injectable } from '@nestjs/common';
import { type BlockSeatsInput, type BlockSeatsResult, ErrorCode, SeatState } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { scheduleNotFound } from '../schedules/schedules.service';
import { manageableVenue } from '../schedules/venue-access';
import { SeatEventsService } from './seat-events.service';

/**
 * Venue staff take seats out of sale (broken seats, house seats) or put them back. Blocking and booking both lock
 * the schedule row first, so a seat is never blocked and booked at once: seats someone holds or bought are skipped.
 */
@Injectable()
export class SeatBlocksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: SeatEventsService,
  ) {}

  async setBlocked(venueId: string, auth: AuthUser, scheduleId: string, input: BlockSeatsInput): Promise<BlockSeatsResult> {
    await manageableVenue(this.prisma, venueId, auth);
    const schedule = await this.prisma.schedule.findFirst({
      where: { id: scheduleId, venueId, deletedAt: null },
      select: { status: true, startTime: true },
    });
    if (!schedule) throw scheduleNotFound();
    if (schedule.status !== 'UPCOMING' || schedule.startTime <= new Date()) {
      throw new AppException(409, ErrorCode.SCHEDULE_NOT_BOOKABLE, 'Seats can only be changed before the showtime or slot starts');
    }

    const { changed, skipped } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM schedules WHERE id = ${scheduleId}::uuid FOR UPDATE`;
      const seats = await tx.seat.findMany({
        where: { id: { in: input.seatIds }, scheduleId },
        select: { id: true, identifier: true, status: true, bookingSeats: { where: { isActive: true }, select: { seatId: true }, take: 1 } },
      });
      if (seats.length !== input.seatIds.length) throw new AppException(400, ErrorCode.SEAT_NOT_FOUND, 'Unknown seat for this schedule');

      const from = input.blocked ? 'AVAILABLE' : 'BLOCKED';
      const taken = seats.filter((s) => s.status === from && s.bookingSeats.length > 0);
      const ids = seats.filter((s) => s.status === from && s.bookingSeats.length === 0).map((s) => s.id);
      if (ids.length > 0) {
        await tx.seat.updateMany({ where: { id: { in: ids }, status: from }, data: { status: input.blocked ? 'BLOCKED' : 'AVAILABLE' } });
        await tx.schedule.update({
          where: { id: scheduleId },
          data: { availableCount: input.blocked ? { decrement: ids.length } : { increment: ids.length } },
        });
      }
      return { changed: ids, skipped: taken.map((s) => s.identifier) };
    });

    if (changed.length > 0) {
      const state = input.blocked ? SeatState.BOOKED : SeatState.AVAILABLE;
      await this.events.publish(scheduleId, changed.map((seatId) => ({ seatId, state })));
    }
    return { changed: changed.length, skipped };
  }
}
