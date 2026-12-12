import type { CreateSupportTicketInput, Page, SupportTicket, SupportTicketDetail } from '@druk/shared';
import { api, toApiError, withRefresh } from './session';

export async function listMyTickets(cursor?: string): Promise<Page<SupportTicket>> {
  const query = { limit: 20, ...(cursor ? { cursor } : {}) };
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/support-tickets', { params: { query } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

export async function getTicket(id: string): Promise<SupportTicketDetail> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/support-tickets/{id}', { params: { path: { id } } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

export async function createTicket(input: CreateSupportTicketInput): Promise<SupportTicketDetail> {
  const { data, error, response } = await withRefresh(() => api.POST('/api/v1/support-tickets', { body: input }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

/** Replying to a resolved ticket reopens it; a closed one answers 409 SUPPORT_TICKET_CLOSED. */
export async function replyTicket(id: string, body: string): Promise<SupportTicketDetail> {
  const { data, error, response } = await withRefresh(() => api.POST('/api/v1/support-tickets/{id}/replies', { params: { path: { id } }, body: { body } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}
