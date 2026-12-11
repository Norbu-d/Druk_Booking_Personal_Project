import { Injectable } from '@nestjs/common';
import {
  type CreateScheduleInput,
  type CreateSlotsInput,
  type CreateSlotsResponse,
  ErrorCode,
  type ListSchedulesQuery,
  MAX_SLOT_DAYS,
  MAX_SLOTS_PER_REQUEST,
  type Page,
  type Schedule,
  type ScheduleDetail,
  type SeatLayout,
  type SeatType,
} from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { isConstraintViolation } from '../../common/db-errors';
import { AppException } from '../../common/exceptions/app.exception';
import { pageTake, toPage } from '../../common/pagination';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { resourceNotFound } from './resources.service';
import { layoutSeats, scheduleSelect, seatMapSelect, toSchedule, toScheduleDetail } from './schedule.mapper';
import { manageableVenue } from './venue-access';
import { datesBetween, minutesOf, zonedToUtc } from './zoned-time';

const OVERLAP_CONSTRAINT = 'schedules_resource_no_overlap';
const overlap = () => new AppException(409, ErrorCode.SCHEDULE_OVERLAP, 'This hall or court is already scheduled at that time');
export const scheduleNotFound = () => new AppException(404, ErrorCode.SCHEDULE_NOT_FOUND, 'Schedule not found');
const DAY_MS = 86_400_000;

/** Schedules can be booked only while UPCOMING/ACTIVE, not deleted, and on a live venue. */
export const bookableScheduleWhere = {
  deletedAt: null,
  status: { in: ['UPCOMING', 'ACTIVE'] },
  venue: { status: 'APPROVED', deletedAt: null },
} satisfies Prisma.ScheduleWhereInput;

@Injectable()
export class SchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  /** One showtime or slot; seats are copied from the resource layout with per-type prices. */
  async create(venueId: string, auth: AuthUser, input: CreateScheduleInput): Promise<Schedule> {
    const venue = await manageableVenue(this.prisma, venueId, auth);
    const resource = await this.findResource(venueId, input.resourceId);
    const startTime = new Date(input.startTime);
    if (startTime <= new Date()) throw new AppException(400, ErrorCode.BAD_REQUEST, 'startTime must be in the future');

    const priceOf = (t: SeatType) => (t === 'STANDARD' ? input.price : (input.seatTypePrices[t] ?? input.price));
    const seats = layoutSeats(resource.seatLayout).map((s) => ({ ...s, price: priceOf(s.seatType) }));
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        const schedule = await tx.schedule.create({
          data: {
            venueId,
            resourceId: resource.id,
            title: input.title,
            description: input.description ?? null,
            startTime,
            endTime: new Date(input.endTime),
            totalCapacity: seats.length,
            availableCount: seats.length,
            basePrice: input.price,
            currency: venue.currency,
          },
          select: { id: true },
        });
        await tx.seat.createMany({ data: seats.map((s) => ({ ...s, scheduleId: schedule.id })) });
        return schedule.id;
      });
      return toSchedule(await this.prisma.schedule.findUniqueOrThrow({ where: { id }, select: scheduleSelect }));
    } catch (e) {
      if (isConstraintViolation(e, OVERLAP_CONSTRAINT)) throw overlap();
      throw e;
    }
  }

  /** Court slots for a date range in the venue's timezone. All or nothing: any overlap rejects the whole request. */
  async createSlots(venueId: string, auth: AuthUser, input: CreateSlotsInput): Promise<CreateSlotsResponse> {
    const venue = await manageableVenue(this.prisma, venueId, auth);
    const resource = await this.findResource(venueId, input.resourceId);
    if (resource.seatLayout) throw new AppException(400, ErrorCode.BAD_REQUEST, 'Slots are for courts and lanes; halls use single schedules');

    const now = Date.now();
    const slotMs = input.slotMinutes * 60_000;
    const perDay = Math.floor((minutesOf(input.dailyEnd) - minutesOf(input.dailyStart)) / input.slotMinutes);
    const slots: { startTime: Date; endTime: Date }[] = [];
    for (const date of datesBetween(input.fromDate, input.toDate).slice(0, MAX_SLOT_DAYS)) {
      const dayStart = zonedToUtc(date, input.dailyStart, venue.timezone).getTime();
      for (let i = 0; i < perDay; i++) {
        const start = dayStart + i * slotMs;
        if (start > now) slots.push({ startTime: new Date(start), endTime: new Date(start + slotMs) });
      }
    }
    if (slots.length === 0) throw new AppException(400, ErrorCode.BAD_REQUEST, 'No future slots in that range');
    if (slots.length > MAX_SLOTS_PER_REQUEST) {
      throw new AppException(400, ErrorCode.BAD_REQUEST, `At most ${MAX_SLOTS_PER_REQUEST} slots per request; use a shorter range`);
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const created = await tx.schedule.createManyAndReturn({
          data: slots.map((s) => ({
            venueId,
            resourceId: resource.id,
            title: input.title,
            ...s,
            totalCapacity: 1,
            availableCount: 1,
            basePrice: input.price,
            currency: venue.currency,
          })),
          select: { id: true },
        });
        await tx.seat.createMany({ data: created.map((s) => ({ scheduleId: s.id, identifier: 'WHOLE', seatType: 'STANDARD' as const, price: input.price })) });
      });
    } catch (e) {
      if (isConstraintViolation(e, OVERLAP_CONSTRAINT)) throw overlap();
      throw e;
    }
    return { created: slots.length };
  }

  /**
   * Cancel a schedule nobody holds or has booked. One conditional UPDATE (available = total) so it cannot race a
   * booking, which decrements available_count on the same row. Refunding booked schedules arrives with payments.
   */
  async cancel(venueId: string, auth: AuthUser, scheduleId: string): Promise<Schedule> {
    await manageableVenue(this.prisma, venueId, auth);
    const { count } = await this.prisma.schedule.updateMany({
      where: {
        id: scheduleId,
        venueId,
        deletedAt: null,
        status: { in: ['UPCOMING', 'ACTIVE'] },
        availableCount: { equals: this.prisma.schedule.fields.totalCapacity },
      },
      data: { status: 'CANCELLED' },
    });
    const row = await this.prisma.schedule.findFirst({ where: { id: scheduleId, venueId, deletedAt: null }, select: scheduleSelect });
    if (!row) throw scheduleNotFound();
    if (count === 0) {
      if (row.status !== 'UPCOMING' && row.status !== 'ACTIVE') {
        throw new AppException(409, ErrorCode.SCHEDULE_NOT_BOOKABLE, 'The schedule is already cancelled or finished');
      }
      throw new AppException(409, ErrorCode.SCHEDULE_HAS_BOOKINGS, 'Seats are held or booked; cancelling with refunds comes with payments');
    }
    return toSchedule(row);
  }

  /** Public: a live venue's upcoming schedules by start time. Cursor = last schedule id (keyset on start time, id). */
  async list(venueId: string, query: ListSchedulesQuery): Promise<Page<Schedule>> {
    const venue = await this.prisma.venue.findFirst({ where: { id: venueId, status: 'APPROVED', deletedAt: null }, select: { id: true } });
    if (!venue) throw new AppException(404, ErrorCode.VENUE_NOT_FOUND, 'Venue not found');

    const from = query.from ? new Date(query.from) : new Date();
    const maxTo = new Date(from.getTime() + MAX_SLOT_DAYS * DAY_MS);
    const to = query.to && new Date(query.to) < maxTo ? new Date(query.to) : maxTo;
    let after: Prisma.ScheduleWhereInput = {};
    if (query.cursor) {
      const c = await this.prisma.schedule.findFirst({ where: { id: query.cursor, venueId }, select: { startTime: true } });
      if (c) after = { OR: [{ startTime: { gt: c.startTime } }, { startTime: c.startTime, id: { gt: query.cursor } }] };
    }
    const rows = await this.prisma.schedule.findMany({
      where: {
        venueId,
        ...bookableScheduleWhere,
        ...(query.resourceId ? { resourceId: query.resourceId } : {}),
        startTime: { gte: from, lt: to },
        ...after,
      },
      orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
      take: pageTake(query.limit),
      select: scheduleSelect,
    });
    return toPage(rows, query.limit, toSchedule);
  }

  /** Public: one schedule with its live seat map. */
  async detail(scheduleId: string): Promise<ScheduleDetail> {
    const row = await this.prisma.schedule.findFirst({
      where: { id: scheduleId, deletedAt: null, venue: { status: 'APPROVED', deletedAt: null } },
      select: { ...scheduleSelect, seats: { select: seatMapSelect } },
    });
    if (!row) throw scheduleNotFound();
    return toScheduleDetail(row, row.seats);
  }

  private async findResource(venueId: string, resourceId: string): Promise<{ id: string; seatLayout: SeatLayout | null }> {
    const r = await this.prisma.resource.findFirst({ where: { id: resourceId, venueId, deletedAt: null }, select: { id: true, seatLayout: true } });
    if (!r) throw resourceNotFound();
    return { id: r.id, seatLayout: (r.seatLayout as SeatLayout | null) ?? null };
  }
}
