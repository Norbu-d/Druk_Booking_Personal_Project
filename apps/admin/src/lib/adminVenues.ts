import type { AdminVenue, Page, VenueStatus } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

function ok<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (error !== undefined || !response.ok || data === undefined) throw toApiError(error, response.status);
  return data;
}

/** Super admin list by status (PENDING = submitted for review), newest first. */
export async function listAdminVenues(status: VenueStatus, cursor?: string): Promise<Page<AdminVenue>> {
  return ok(await withRefresh(() => api.GET('/api/v1/admin/venues', { params: { query: { status, limit: 20, ...(cursor ? { cursor } : {}) } } })));
}

/** A short-lived link to view one uploaded document. */
export async function documentUrl(venueId: string, documentId: string): Promise<string> {
  return ok(await withRefresh(() => api.GET('/api/v1/admin/venues/{id}/documents/{documentId}/url', { params: { path: { id: venueId, documentId } } }))).url;
}

export type ReviewAction = 'approve' | 'reject' | 'suspend' | 'reinstate';

/** reject and suspend need a reason (5-500 characters); the owner is emailed either way. */
export async function reviewVenue(id: string, action: ReviewAction, reason?: string): Promise<AdminVenue> {
  const params = { params: { path: { id } } };
  switch (action) {
    case 'approve':
      return ok(await withRefresh(() => api.PATCH('/api/v1/admin/venues/{id}/approve', params)));
    case 'reinstate':
      return ok(await withRefresh(() => api.PATCH('/api/v1/admin/venues/{id}/reinstate', params)));
    case 'reject':
      return ok(await withRefresh(() => api.PATCH('/api/v1/admin/venues/{id}/reject', { ...params, body: { reason: reason ?? '' } })));
    case 'suspend':
      return ok(await withRefresh(() => api.PATCH('/api/v1/admin/venues/{id}/suspend', { ...params, body: { reason: reason ?? '' } })));
  }
}
