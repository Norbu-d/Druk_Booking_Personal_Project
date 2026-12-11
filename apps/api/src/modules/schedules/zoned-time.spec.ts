import { datesBetween, minutesOf, zonedToUtc } from './zoned-time';

describe('zoned time', () => {
  it('converts Bhutan wall time (UTC+6) to UTC', () => {
    expect(zonedToUtc('2027-01-15', '06:00', 'Asia/Thimphu').toISOString()).toBe('2027-01-15T00:00:00.000Z');
    expect(zonedToUtc('2027-01-15', '02:30', 'Asia/Thimphu').toISOString()).toBe('2027-01-14T20:30:00.000Z');
  });

  it('handles daylight saving zones', () => {
    expect(zonedToUtc('2027-07-01', '09:00', 'Europe/London').toISOString()).toBe('2027-07-01T08:00:00.000Z');
    expect(zonedToUtc('2027-01-01', '09:00', 'Europe/London').toISOString()).toBe('2027-01-01T09:00:00.000Z');
  });

  it('lists dates inclusively and parses times', () => {
    expect(datesBetween('2027-02-27', '2027-03-01')).toEqual(['2027-02-27', '2027-02-28', '2027-03-01']);
    expect(minutesOf('18:30')).toBe(1110);
  });
});
