import { MAX_SEATS_PER_BOOKING, type ScheduleDetail, type Seat, type SeatUpdate } from '@druk/shared';

/** Courts, lanes and pitches are booked whole: one seat named WHOLE. */
export const isWholeResource = (seats: Seat[]): boolean => seats.length === 1 && seats[0]!.identifier === 'WHOLE';

export interface SeatRowView {
  label: string;
  seats: Seat[];
}

/** Groups A1..A12, B1.. into rows in layout order (rows A..Z, AA..; seats by number). */
export function seatRows(seats: Seat[]): SeatRowView[] {
  const rows = new Map<string, Seat[]>();
  for (const seat of seats) {
    const label = /^([A-Z]{1,2})\d+$/.exec(seat.identifier)?.[1] ?? '?';
    rows.set(label, [...(rows.get(label) ?? []), seat]);
  }
  const num = (s: Seat) => Number(/\d+$/.exec(s.identifier)?.[0] ?? 0);
  return [...rows.entries()]
    .sort(([a], [b]) => a.length - b.length || a.localeCompare(b))
    .map(([label, row]) => ({ label, seats: row.sort((x, y) => num(x) - num(y)) }));
}

/** Applies a realtime update for this schedule; other schedules' updates are ignored. */
export function applySeatUpdate(detail: ScheduleDetail, update: SeatUpdate): ScheduleDetail {
  if (update.scheduleId !== detail.id) return detail;
  const states = new Map(update.seats.map((s) => [s.seatId, s.state]));
  const seats = detail.seats.map((s) => (states.has(s.id) ? { ...s, state: states.get(s.id)! } : s));
  return { ...detail, seats, availableCount: seats.filter((s) => s.state === 'AVAILABLE').length };
}

/** Toggles a seat in the selection: only available seats, at most MAX_SEATS_PER_BOOKING. */
export function toggleSeat(selected: string[], seat: Seat): string[] {
  if (selected.includes(seat.id)) return selected.filter((id) => id !== seat.id);
  if (seat.state !== 'AVAILABLE' || selected.length >= MAX_SEATS_PER_BOOKING) return selected;
  return [...selected, seat.id];
}

/** Drops selected seats that someone else has just taken. */
export const keepAvailable = (selected: string[], seats: Seat[]): string[] =>
  selected.filter((id) => seats.find((s) => s.id === id)?.state === 'AVAILABLE');
