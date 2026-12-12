import { type MovieDetail, type NowShowing, type Schedule, zonedToday } from '@druk/shared';
import { api, toApiError, withRefresh } from './session';

/** Films with bookable showtimes at live venues, soonest first. */
export async function listNowShowing(): Promise<NowShowing[]> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/movies', { params: { query: { limit: 30 } } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data.items;
}

/** A film with its bookable showtimes in the next two weeks. */
export async function getMovie(id: string): Promise<MovieDetail> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/movies/{id}', { params: { path: { id } } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

/** Showtimes still to start, grouped by venue-local date in start order (only days that have one). */
export function showsByDay(schedules: Schedule[], timeZone: string, now = Date.now()): { date: string; shows: Schedule[] }[] {
  const days = new Map<string, Schedule[]>();
  for (const s of [...schedules].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    if (Date.parse(s.startTime) <= now) continue;
    const date = zonedToday(timeZone, new Date(s.startTime));
    days.set(date, [...(days.get(date) ?? []), s]);
  }
  return [...days.entries()].map(([date, shows]) => ({ date, shows }));
}
