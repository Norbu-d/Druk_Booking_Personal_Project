import { ErrorCode, type OwnVenue, type UpdateVenueInput } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

/** The signed-in admin's venue, or null when they have none (VENUE_NOT_FOUND). */
export async function getMyVenue(): Promise<OwnVenue | null> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/venues/mine'));
  if (data) return data;
  const err = toApiError(error, response.status);
  if (err.errorCode === ErrorCode.VENUE_NOT_FOUND) return null;
  throw err;
}

/** Contact details and refund policy of an approved venue. Send only the fields that changed. */
export async function updateVenue(id: string, input: UpdateVenueInput): Promise<void> {
  const { error, response } = await withRefresh(() => api.PATCH('/api/v1/venues/{id}', { params: { path: { id } }, body: input }));
  if (error || !response.ok) throw toApiError(error, response.status);
}
