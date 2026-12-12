import type { AdminSupportTicket, AdminSupportTicketDetail, Page, SupportTicketStatus } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

function ok<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (error !== undefined || !response.ok || data === undefined) throw toApiError(error, response.status);
  return data;
}

/** No status: the active queue (open and in progress), oldest first. */
export async function listSupportTickets(status: SupportTicketStatus | undefined, cursor?: string): Promise<Page<AdminSupportTicket>> {
  const query = { limit: 20, ...(status ? { status } : {}), ...(cursor ? { cursor } : {}) };
  return ok(await withRefresh(() => api.GET('/api/v1/admin/support-tickets', { params: { query } })));
}

export async function getSupportTicket(id: string): Promise<AdminSupportTicketDetail> {
  return ok(await withRefresh(() => api.GET('/api/v1/admin/support-tickets/{id}', { params: { path: { id } } })));
}

export async function takeSupportTicket(id: string): Promise<AdminSupportTicketDetail> {
  return ok(await withRefresh(() => api.POST('/api/v1/admin/support-tickets/{id}/assign', { params: { path: { id } } })));
}

/** The customer is notified in the app; resolve marks the ticket resolved in the same step. */
export async function replySupportTicket(id: string, body: string, resolve: boolean): Promise<AdminSupportTicketDetail> {
  return ok(await withRefresh(() => api.POST('/api/v1/admin/support-tickets/{id}/replies', { params: { path: { id } }, body: { body, resolve } })));
}

export async function setSupportTicketStatus(id: string, status: SupportTicketStatus): Promise<AdminSupportTicketDetail> {
  return ok(await withRefresh(() => api.PATCH('/api/v1/admin/support-tickets/{id}/status', { params: { path: { id } }, body: { status } })));
}
