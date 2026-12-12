import { type Resource, type Schedule, type ScheduleDetail, type SeatLayout, SeatState, type SeatType } from '@druk/shared';
import type { Prisma } from '../../generated/prisma/client';

/** Schedules can be booked only while UPCOMING/ACTIVE, not deleted, and on a live venue. */
export const bookableScheduleWhere = {
  deletedAt: null,
  status: { in: ['UPCOMING', 'ACTIVE'] },
  venue: { status: 'APPROVED', deletedAt: null },
} satisfies Prisma.ScheduleWhereInput;

export const resourceSelect = { id: true, venueId: true, name: true, seatLayout: true, createdAt: true } as const;
type ResourceRow = Prisma.ResourceGetPayload<{ select: typeof resourceSelect }>;

/** Seats a layout produces: A1..A12, B1.. in row order. A null layout is one whole-unit seat. */
export function layoutSeats(layout: SeatLayout | null): { identifier: string; seatType: SeatType }[] {
  if (!layout) return [{ identifier: 'WHOLE', seatType: 'STANDARD' }];
  return layout.rows.flatMap((r) => Array.from({ length: r.seats }, (_, i) => ({ identifier: `${r.label}${i + 1}`, seatType: r.seatType })));
}

export function toResource(r: ResourceRow): Resource {
  const seatLayout = (r.seatLayout as SeatLayout | null) ?? null;
  return {
    id: r.id,
    venueId: r.venueId,
    name: r.name,
    seatLayout,
    seatCount: layoutSeats(seatLayout).length,
    createdAt: r.createdAt.toISOString(),
  };
}

export const scheduleSelect = {
  id: true,
  venueId: true,
  resourceId: true,
  movieId: true,
  title: true,
  description: true,
  posterUrl: true,
  startTime: true,
  endTime: true,
  basePrice: true,
  currency: true,
  status: true,
  totalCapacity: true,
  availableCount: true,
  resource: { select: { name: true } },
} as const;
type ScheduleRow = Prisma.ScheduleGetPayload<{ select: typeof scheduleSelect }>;

export function toSchedule(s: ScheduleRow): Schedule {
  return {
    id: s.id,
    venueId: s.venueId,
    resourceId: s.resourceId,
    resourceName: s.resource.name,
    movieId: s.movieId,
    title: s.title,
    description: s.description,
    posterUrl: s.posterUrl,
    startTime: s.startTime.toISOString(),
    endTime: s.endTime.toISOString(),
    price: s.basePrice,
    currency: s.currency,
    status: s.status,
    totalCapacity: s.totalCapacity,
    availableCount: s.availableCount,
  };
}

export const seatMapSelect = {
  id: true,
  identifier: true,
  seatType: true,
  price: true,
  status: true,
  bookingSeats: { where: { isActive: true }, select: { booking: { select: { bookingStatus: true, expiresAt: true } } } },
} as const;
type SeatRow = Prisma.SeatGetPayload<{ select: typeof seatMapSelect }>;

/** Live state from the active booking (if any). An overdue hold counts as free: the sweeper is about to expire it. */
export function seatState(seat: SeatRow, now: Date): SeatState {
  if (seat.status === 'BLOCKED') return SeatState.BOOKED;
  const booking = seat.bookingSeats[0]?.booking;
  if (!booking) return SeatState.AVAILABLE;
  if (booking.bookingStatus === 'PENDING') return booking.expiresAt && booking.expiresAt > now ? SeatState.LOCKED : SeatState.AVAILABLE;
  return SeatState.BOOKED;
}

/** Natural seat order: row label, then number (A2 before A10). */
export function compareSeats(a: { identifier: string }, b: { identifier: string }): number {
  const pa = /^([A-Z]+)(\d+)$/.exec(a.identifier);
  const pb = /^([A-Z]+)(\d+)$/.exec(b.identifier);
  if (!pa || !pb) return a.identifier.localeCompare(b.identifier);
  const [, la = '', na = '0'] = pa;
  const [, lb = '', nb = '0'] = pb;
  return la.length - lb.length || la.localeCompare(lb) || Number(na) - Number(nb);
}

export function toScheduleDetail(s: ScheduleRow, seats: SeatRow[], now = new Date()): ScheduleDetail {
  return {
    ...toSchedule(s),
    seats: [...seats]
      .sort(compareSeats)
      .map((seat) => ({
        id: seat.id,
        identifier: seat.identifier,
        seatType: seat.seatType,
        price: seat.price,
        state: seatState(seat, now),
        blocked: seat.status === 'BLOCKED',
      })),
  };
}
