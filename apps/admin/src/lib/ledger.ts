import type { CreatePayoutInput, Page, Payout, PayoutStatus, RevenueReport } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

function ok<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (error !== undefined || !response.ok || data === undefined) throw toApiError(error, response.status);
  return data;
}

/** Platform revenue in [from, to): sales when paid, refunds when sent, fee net of refunded shares. */
export async function getRevenue(from: string, to: string): Promise<RevenueReport> {
  return ok(await withRefresh(() => api.GET('/api/v1/admin/revenue', { params: { query: { from, to } } })));
}

export async function listPayouts(status: PayoutStatus, cursor?: string): Promise<Page<Payout>> {
  return ok(await withRefresh(() => api.GET('/api/v1/admin/payouts', { params: { query: { status, limit: 20, ...(cursor ? { cursor } : {}) } } })));
}

/** Freezes a venue's statement for an ended period (409 PAYOUT_OVERLAP when part of it is already covered). */
export async function createPayout(input: CreatePayoutInput): Promise<Payout> {
  return ok(await withRefresh(() => api.POST('/api/v1/admin/payouts', { body: input })));
}

export async function markPayoutPaid(id: string, reference: string): Promise<Payout> {
  return ok(await withRefresh(() => api.PATCH('/api/v1/admin/payouts/{id}/paid', { params: { path: { id } }, body: { reference } })));
}
