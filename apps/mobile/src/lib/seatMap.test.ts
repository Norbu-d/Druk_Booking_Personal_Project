import type { ScheduleDetail, Seat } from '@druk/shared';
import { applySeatUpdate, isWholeResource, keepAvailable, seatRows, toggleSeat } from './seatMap';

const seat = (identifier: string, state: Seat['state'] = 'AVAILABLE'): Seat => ({ id: `id-${identifier}`, identifier, seatType: 'STANDARD', price: 30_000, state, blocked: false });

describe('seat map helpers', () => {
  it('groups seats into rows in layout order with numeric seat order', () => {
    const rows = seatRows([seat('B2'), seat('AA1'), seat('A10'), seat('A2'), seat('B1'), seat('A1')]);
    expect(rows.map((r) => `${r.label}:${r.seats.map((s) => s.identifier).join(',')}`)).toEqual(['A:A1,A2,A10', 'B:B1,B2', 'AA:AA1']);
  });

  it('recognises a court booked whole', () => {
    expect(isWholeResource([seat('WHOLE')])).toBe(true);
    expect(isWholeResource([seat('A1')])).toBe(false);
  });

  it('applies updates for its own schedule and recounts availability', () => {
    const detail = { id: 's1', seats: [seat('A1'), seat('A2')], availableCount: 2 } as unknown as ScheduleDetail;
    const next = applySeatUpdate(detail, { scheduleId: 's1', seats: [{ seatId: 'id-A1', state: 'LOCKED' }] });
    expect(next.seats.map((s) => s.state)).toEqual(['LOCKED', 'AVAILABLE']);
    expect(next.availableCount).toBe(1);
    expect(applySeatUpdate(detail, { scheduleId: 'other', seats: [{ seatId: 'id-A1', state: 'BOOKED' }] })).toBe(detail);
  });

  it('toggles only available seats, up to the booking limit, and drops seats others took', () => {
    expect(toggleSeat([], seat('A1'))).toEqual(['id-A1']);
    expect(toggleSeat(['id-A1'], seat('A1'))).toEqual([]);
    expect(toggleSeat([], seat('A2', 'BOOKED'))).toEqual([]);
    const ten = Array.from({ length: 10 }, (_, i) => `x${i}`);
    expect(toggleSeat(ten, seat('A3'))).toBe(ten);
    expect(keepAvailable(['id-A1', 'id-A2'], [seat('A1', 'LOCKED'), seat('A2')])).toEqual(['id-A2']);
  });
});
