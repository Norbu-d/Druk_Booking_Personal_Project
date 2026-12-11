import { addMonths } from './months';

describe('addMonths', () => {
  const at = (iso: string) => new Date(iso);

  it('keeps the day and time of day', () => {
    expect(addMonths(at('2026-03-15T06:30:00.000Z'), 1).toISOString()).toBe('2026-04-15T06:30:00.000Z');
  });

  it('clamps to the last day of a shorter month', () => {
    expect(addMonths(at('2026-01-31T00:00:00.000Z'), 1).toISOString()).toBe('2026-02-28T00:00:00.000Z');
    expect(addMonths(at('2028-01-31T00:00:00.000Z'), 1).toISOString()).toBe('2028-02-29T00:00:00.000Z');
  });

  it('crosses years and does not mutate its input', () => {
    const from = at('2026-11-30T00:00:00.000Z');
    expect(addMonths(from, 12).toISOString()).toBe('2027-11-30T00:00:00.000Z');
    expect(addMonths(from, 3).toISOString()).toBe('2027-02-28T00:00:00.000Z');
    expect(from.toISOString()).toBe('2026-11-30T00:00:00.000Z');
  });
});
