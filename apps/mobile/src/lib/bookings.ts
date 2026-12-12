import { type Booking, type BookingStatus, IDEMPOTENCY_HEADER, type Page, type ScheduleDetail } from '@druk/shared';
import { api, toApiError, withRefresh } from './session';

/**
 * A fresh Idempotency-Key. Make one per user action and reuse it when retrying that action, so a retried
 * hold or cancel replays the first answer instead of doing it twice.
 */
export function newIdempotencyKey(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export async function getSchedule(id: string): Promise<ScheduleDetail> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/schedules/{id}', { params: { path: { id } } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

/** Holds the seats for 10 minutes (409 SEAT_LOCKED when someone was faster). */
export async function holdSeats(scheduleId: string, seatIds: string[], key: string): Promise<Booking> {
  const { data, error, response } = await withRefresh(() =>
    api.POST('/api/v1/bookings', { params: { header: { [IDEMPOTENCY_HEADER]: key } }, body: { scheduleId, seatIds } }),
  );
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

export async function getBooking(id: string): Promise<Booking> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/bookings/{id}', { params: { path: { id } } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

/** A hold just ends; a paid booking is refunded per its policy snapshot. */
export async function cancelBooking(id: string, key: string): Promise<Booking> {
  const { data, error, response } = await withRefresh(() =>
    api.POST('/api/v1/bookings/{id}/cancel', { params: { path: { id }, header: { [IDEMPOTENCY_HEADER]: key } } }),
  );
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

/** The signed-in customer's bookings, newest first; status narrows the list. */
export async function listMyBookings(status: BookingStatus | undefined, cursor?: string): Promise<Page<Booking>> {
  const query = { limit: 20, ...(status ? { status } : {}), ...(cursor ? { cursor } : {}) };
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/users/me/bookings', { params: { query } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}
