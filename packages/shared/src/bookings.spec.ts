import { createBookingSchema, createScheduleSchema, createSlotsSchema, seatLayoutSchema } from './bookings';

const id = '01936b2c-0000-7000-8000-000000000001';

describe('booking schemas', () => {
  it('validates hall layouts: unique rows, seat cap, default seat type', () => {
    const ok = seatLayoutSchema.parse({ rows: [{ label: 'A', seats: 10 }] });
    expect(ok.rows[0]?.seatType).toBe('STANDARD');
    expect(seatLayoutSchema.safeParse({ rows: [{ label: 'A', seats: 5 }, { label: 'A', seats: 5 }] }).success).toBe(false);
    expect(seatLayoutSchema.safeParse({ rows: [{ label: 'a1', seats: 5 }] }).success).toBe(false);
    const big = { rows: Array.from({ length: 20 }, (_, i) => ({ label: String.fromCharCode(65 + i), seats: 60 })) };
    expect(seatLayoutSchema.safeParse(big).success).toBe(false); // 1200 > 1000
  });

  it('requires a schedule to end after it starts, within 24 h', () => {
    const base = { resourceId: id, title: 'Show', price: 100 };
    expect(createScheduleSchema.safeParse({ ...base, startTime: '2027-01-01T10:00:00Z', endTime: '2027-01-01T12:00:00Z' }).success).toBe(true);
    expect(createScheduleSchema.safeParse({ ...base, startTime: '2027-01-01T10:00:00Z', endTime: '2027-01-01T10:00:00Z' }).success).toBe(false);
    expect(createScheduleSchema.safeParse({ ...base, startTime: '2027-01-01T10:00:00Z', endTime: '2027-01-02T11:00:00Z' }).success).toBe(false);
    expect(createScheduleSchema.safeParse({ ...base, startTime: '2027-01-01T10:00:00', endTime: '2027-01-01T12:00:00Z' }).success).toBe(false);
  });

  it('bounds slot generation', () => {
    const base = { resourceId: id, title: 'Futsal', dailyStart: '06:00', dailyEnd: '22:00', slotMinutes: 60, price: 80_000 };
    expect(createSlotsSchema.safeParse({ ...base, fromDate: '2027-01-01', toDate: '2027-01-31' }).success).toBe(true);
    expect(createSlotsSchema.safeParse({ ...base, fromDate: '2027-01-01', toDate: '2027-02-01' }).success).toBe(false);
    expect(createSlotsSchema.safeParse({ ...base, fromDate: '2027-01-02', toDate: '2027-01-01' }).success).toBe(false);
    expect(createSlotsSchema.safeParse({ ...base, fromDate: '2027-01-01', toDate: '2027-01-01', dailyEnd: '05:00' }).success).toBe(false);
  });

  it('caps seats per booking and refuses duplicates', () => {
    expect(createBookingSchema.safeParse({ scheduleId: id, seatIds: [id] }).success).toBe(true);
    expect(createBookingSchema.safeParse({ scheduleId: id, seatIds: [id, id] }).success).toBe(false);
    expect(createBookingSchema.safeParse({ scheduleId: id, seatIds: [] }).success).toBe(false);
  });
});
