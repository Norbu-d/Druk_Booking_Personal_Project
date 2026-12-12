import type { Notification, Page } from '@druk/shared';
import { api, toApiError, withRefresh } from './session';

export async function listNotifications(cursor?: string): Promise<Page<Notification>> {
  const query = { limit: 20, ...(cursor ? { cursor } : {}) };
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/users/me/notifications', { params: { query } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

export async function unreadCount(): Promise<number> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/users/me/notifications/unread-count'));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data.unread;
}

/** Marks the given notifications read, or all of them. */
export async function markRead(target: { ids: string[] } | { all: true }): Promise<number> {
  const { data, error, response } = await withRefresh(() => api.PATCH('/api/v1/users/me/notifications/read', { body: target }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data.updated;
}

/** Where a notification leads in the app (deep-link data from the API), or null when it has nowhere to go. */
export function notificationTarget(data: Record<string, string> | null): { pathname: '/booking/[id]' | '/venue/[id]' | '/support/[id]'; params: { id: string } } | null {
  if (data?.screen === 'booking' && data.bookingId) return { pathname: '/booking/[id]', params: { id: data.bookingId } };
  if (data?.screen === 'venue' && data.venueId) return { pathname: '/venue/[id]', params: { id: data.venueId } };
  if (data?.screen === 'support' && data.ticketId) return { pathname: '/support/[id]', params: { id: data.ticketId } };
  return null;
}
