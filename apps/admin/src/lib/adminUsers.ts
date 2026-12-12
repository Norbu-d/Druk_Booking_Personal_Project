import type { AdminUser, Page, Role } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

function ok<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (error !== undefined || !response.ok || data === undefined) throw toApiError(error, response.status);
  return data;
}

/** Super admin: accounts newest first; q (2+ characters) matches name, email or phone. */
export async function listUsers(filter: { q?: string; role?: Role }, cursor?: string): Promise<Page<AdminUser>> {
  const query = { limit: 25, ...(filter.q ? { q: filter.q } : {}), ...(filter.role ? { role: filter.role } : {}), ...(cursor ? { cursor } : {}) };
  return ok(await withRefresh(() => api.GET('/api/v1/admin/users', { params: { query } })));
}

/** Ends the account's sessions and blocks sign-in; the reason is audited. */
export async function suspendUser(id: string, reason: string): Promise<AdminUser> {
  return ok(await withRefresh(() => api.POST('/api/v1/admin/users/{id}/suspend', { params: { path: { id } }, body: { reason } })));
}

export async function reactivateUser(id: string): Promise<AdminUser> {
  return ok(await withRefresh(() => api.POST('/api/v1/admin/users/{id}/reactivate', { params: { path: { id } } })));
}
