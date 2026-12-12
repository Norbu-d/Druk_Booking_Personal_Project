import type { Page, PublicVenue, Schedule, VenueType } from '@druk/shared';
import { api, toApiError, withRefresh } from './session';

/** Live venues, newest first (public endpoint; signed-in calls still carry the token). */
export async function listVenues(type: VenueType | undefined, cursor?: string): Promise<Page<PublicVenue>> {
  const query = { limit: 20, ...(type ? { type } : {}), ...(cursor ? { cursor } : {}) };
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/venues', { params: { query } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

export async function getVenue(id: string): Promise<PublicVenue> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/venues/{id}', { params: { path: { id } } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

/** Every bookable showtime or slot in [from, to), following the cursor (start time order). */
export async function listUpcomingSchedules(venueId: string, from: string, to: string): Promise<Schedule[]> {
  const all: Schedule[] = [];
  let cursor: string | undefined;
  do {
    const query = { from, to, limit: 100, ...(cursor ? { cursor } : {}) };
    const { data, error, response } = await withRefresh(() => api.GET('/api/v1/venues/{venueId}/schedules', { params: { path: { venueId }, query } }));
    if (!response.ok || !data) throw toApiError(error, response.status);
    all.push(...data.items);
    cursor = data.nextCursor ?? undefined;
  } while (cursor);
  return all.filter((s) => s.status === 'UPCOMING');
}
