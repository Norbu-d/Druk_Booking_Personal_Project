import type { Page, PaymentMismatch, RecordSubscriptionPaymentInput, SubscriptionRecord, SubscriptionState, VenueSubscription, VenueSubscriptionDetail } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

function ok<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (error !== undefined || !response.ok || data === undefined) throw toApiError(error, response.status);
  return data;
}

/** Approved venues with their subscription state; state filters (PAST_DUE to chase payments). */
export async function listSubscriptions(state: SubscriptionState | undefined, cursor?: string): Promise<Page<VenueSubscription>> {
  return ok(
    await withRefresh(() => api.GET('/api/v1/admin/subscriptions', { params: { query: { limit: 20, ...(state ? { state } : {}), ...(cursor ? { cursor } : {}) } } })),
  );
}

export async function getVenueSubscription(venueId: string): Promise<VenueSubscriptionDetail> {
  return ok(await withRefresh(() => api.GET('/api/v1/admin/venues/{id}/subscription', { params: { path: { id: venueId } } })));
}

/** One paid period starting at the end of the last one (or now); 409 SUBSCRIPTION_OVERLAP if it would overlap. */
export async function recordSubscriptionPayment(venueId: string, input: RecordSubscriptionPaymentInput): Promise<SubscriptionRecord> {
  return ok(await withRefresh(() => api.POST('/api/v1/admin/venues/{id}/subscription/payments', { params: { path: { id: venueId } }, body: input })));
}

export async function voidSubscription(id: string, reason: string): Promise<SubscriptionRecord> {
  return ok(await withRefresh(() => api.PATCH('/api/v1/admin/subscriptions/{id}/void', { params: { path: { id } }, body: { reason } })));
}

/** Payments a provider reported with another amount or currency (never confirmed). */
export async function listMismatches(cursor?: string): Promise<Page<PaymentMismatch>> {
  return ok(await withRefresh(() => api.GET('/api/v1/admin/payments/mismatches', { params: { query: { limit: 20, ...(cursor ? { cursor } : {}) } } })));
}
