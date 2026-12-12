import { describe, expect, it } from 'vitest';
import { formatMoney, parseMoney } from './money';
import { nextDay, previousMonth, zonedDayRange, zonedMonthRange, zonedTime, zonedToday, zonedToIso } from './time';

describe('venue time', () => {
  it('converts Thimphu wall time (UTC+6) to an instant and back', () => {
    expect(zonedToIso('2027-01-10', '18:30', 'Asia/Thimphu')).toBe('2027-01-10T12:30:00.000Z');
    expect(zonedTime('2027-01-10T12:30:00.000Z', 'Asia/Thimphu')).toBe('18:30');
  });

  it('handles midnight, month ends and DST zones', () => {
    expect(zonedDayRange('2027-01-31', 'Asia/Thimphu')).toEqual({ from: '2027-01-30T18:00:00.000Z', to: '2027-01-31T18:00:00.000Z' });
    expect(nextDay('2028-02-28')).toBe('2028-02-29');
    expect(zonedToIso('2027-07-01', '09:00', 'Europe/London')).toBe('2027-07-01T08:00:00.000Z');
  });

  it('gives month ranges and the previous month in venue time', () => {
    expect(zonedMonthRange('2026-12', 'Asia/Thimphu')).toEqual({ from: '2026-11-30T18:00:00.000Z', to: '2026-12-31T18:00:00.000Z' });
    expect(previousMonth('Asia/Thimphu', new Date('2027-01-05T00:00:00Z'))).toBe('2026-12');
    expect(previousMonth('Asia/Thimphu', new Date('2027-03-31T20:00:00Z'))).toBe('2027-03');
  });

  it('knows the venue-local date', () => {
    expect(zonedToday('Asia/Thimphu', new Date('2027-01-10T19:00:00Z'))).toBe('2027-01-11');
  });
});

describe('money', () => {
  it('formats and parses Nu amounts in chhertum', () => {
    expect(formatMoney(30_000, 'BTN')).toBe('Nu 300');
    expect(formatMoney(30_050, 'BTN')).toBe('Nu 300.50');
    expect(parseMoney('300.5')).toBe(30_050);
    expect(parseMoney('300')).toBe(30_000);
    expect(parseMoney('-1')).toBeNull();
    expect(parseMoney('1.234')).toBeNull();
  });
});
