import type { Page, PublicVenue, VenueType } from '@druk/shared';
import { api, toApiError, withRefresh } from './session';

/** Live venues, newest first (public endpoint; signed-in calls still carry the token). */
export async function listVenues(type: VenueType | undefined, cursor?: string): Promise<Page<PublicVenue>> {
  const query = { limit: 20, ...(type ? { type } : {}), ...(cursor ? { cursor } : {}) };
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/venues', { params: { query } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}
