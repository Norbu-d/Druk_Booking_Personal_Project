import type { BookingStatus, Page, Payout, RevenueReport, VenueBooking } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

function ok<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (error !== undefined || !response.ok || data === undefined) throw toApiError(error, response.status);
  return data;
}

/** The venue's bookings, newest first (confirmed, completed and cancelled unless a status is given). */
export async function listVenueBookings(venueId: string, status: BookingStatus | undefined, cursor?: string): Promise<Page<VenueBooking>> {
  return ok(
    await withRefresh(() =>
      api.GET('/api/v1/venues/{venueId}/bookings', { params: { path: { venueId }, query: { limit: 25, ...(status ? { status } : {}), ...(cursor ? { cursor } : {}) } } }),
    ),
  );
}

export async function getVenueRevenue(venueId: string, from: string, to: string): Promise<RevenueReport> {
  return ok(await withRefresh(() => api.GET('/api/v1/venues/{venueId}/revenue', { params: { path: { venueId }, query: { from, to } } })));
}

export async function listVenuePayouts(venueId: string, cursor?: string): Promise<Page<Payout>> {
  return ok(await withRefresh(() => api.GET('/api/v1/venues/{venueId}/payouts', { params: { path: { venueId }, query: { limit: 12, ...(cursor ? { cursor } : {}) } } })));
}
