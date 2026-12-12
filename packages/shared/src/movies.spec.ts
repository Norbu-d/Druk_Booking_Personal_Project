import { createMovieSchema, updateMovieSchema } from './movies';
import { createScheduleSchema } from './bookings';
import { endAfter, formatRuntime } from './time';

describe('movies', () => {
  it('needs a runtime and an https poster', () => {
    expect(createMovieSchema.safeParse({ title: 'Film', runtimeMinutes: 120 }).success).toBe(true);
    expect(createMovieSchema.safeParse({ title: 'Film' }).success).toBe(false);
    expect(createMovieSchema.safeParse({ title: 'Film', runtimeMinutes: 120, posterUrl: 'http://x.example/p.jpg' }).success).toBe(false);
    expect(createMovieSchema.safeParse({ title: 'Film', runtimeMinutes: 120, posterUrl: 'https://x.example/p.jpg' }).success).toBe(true);
  });

  it('updates need at least one field and may clear optional ones', () => {
    expect(updateMovieSchema.safeParse({}).success).toBe(false);
    expect(updateMovieSchema.safeParse({ posterUrl: null }).success).toBe(true);
  });

  it('a showtime needs a title or a movie', () => {
    const base = { resourceId: '01936b2c-0000-7000-8000-0000000000b1', startTime: '2027-01-10T12:30:00Z', endTime: '2027-01-10T15:00:00Z', price: 1 };
    expect(createScheduleSchema.safeParse(base).success).toBe(false);
    expect(createScheduleSchema.safeParse({ ...base, movieId: '01936b2c-0000-7000-8000-0000000000c1' }).success).toBe(true);
    expect(createScheduleSchema.safeParse({ ...base, title: 'Futsal' }).success).toBe(true);
  });

  it('formats runtimes and end times', () => {
    expect(formatRuntime(135)).toBe('2 h 15 min');
    expect(formatRuntime(120)).toBe('2 h');
    expect(formatRuntime(45)).toBe('45 min');
    expect(endAfter('18:00', 135)).toBe('20:15');
    expect(endAfter('18:00', 133)).toBe('20:15');
    expect(endAfter('22:30', 150)).toBe('01:00');
  });
});
