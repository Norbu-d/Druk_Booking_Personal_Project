import type { TicketScanResult } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

/** Admits a ticket once: the API marks it used. Errors carry a code (TICKET_ALREADY_USED, ...) and a safe message. */
export async function scanTicket(token: string): Promise<TicketScanResult> {
  const { data, error, response } = await withRefresh(() => api.POST('/api/v1/tickets/scan', { body: { token } }));
  if (error !== undefined || !data) throw toApiError(error, response.status);
  return data;
}
