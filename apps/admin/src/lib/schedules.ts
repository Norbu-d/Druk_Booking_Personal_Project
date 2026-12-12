import type { BlockSeatsResult, CreateResourceInput, CreateScheduleInput, CreateSlotsInput, Resource, Schedule, ScheduleDetail } from '@druk/shared';
import { toApiError } from './api';
import { api, withRefresh } from './session';

/** Throws the API's error (message safe to show) unless the call succeeded. */
function ok<T>({ data, error, response }: { data?: T; error?: unknown; response: Response }): T {
  if (error !== undefined || !response.ok) throw toApiError(error, response.status);
  return data as T;
}

export async function listResources(venueId: string): Promise<Resource[]> {
  return ok(await withRefresh(() => api.GET('/api/v1/venues/{venueId}/resources', { params: { path: { venueId } } }))).items;
}

export async function createResource(venueId: string, input: CreateResourceInput): Promise<Resource> {
  return ok(await withRefresh(() => api.POST('/api/v1/venues/{venueId}/resources', { params: { path: { venueId } }, body: input })));
}

export async function deleteResource(venueId: string, resourceId: string): Promise<void> {
  ok(await withRefresh(() => api.DELETE('/api/v1/venues/{venueId}/resources/{resourceId}', { params: { path: { venueId, resourceId } } })));
}

/** Every schedule starting in [from, to), following cursors (a day has few; capped at 500). */
export async function listSchedules(venueId: string, from: string, to: string): Promise<Schedule[]> {
  const all: Schedule[] = [];
  let cursor: string | undefined;
  do {
    const page = ok(
      await withRefresh(() =>
        api.GET('/api/v1/venues/{venueId}/schedules', { params: { path: { venueId }, query: { from, to, limit: 100, ...(cursor ? { cursor } : {}) } } }),
      ),
    );
    all.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && all.length < 500);
  return all;
}

export async function createSchedule(venueId: string, input: CreateScheduleInput): Promise<Schedule> {
  return ok(await withRefresh(() => api.POST('/api/v1/venues/{venueId}/schedules', { params: { path: { venueId } }, body: input })));
}

export async function cancelSchedule(venueId: string, scheduleId: string): Promise<Schedule> {
  return ok(await withRefresh(() => api.POST('/api/v1/venues/{venueId}/schedules/{scheduleId}/cancel', { params: { path: { venueId, scheduleId } } })));
}

/** Court slots for a date range in the venue time zone; all or nothing (an overlap rejects the whole request). */
export async function createSlots(venueId: string, input: CreateSlotsInput): Promise<number> {
  return ok(await withRefresh(() => api.POST('/api/v1/venues/{venueId}/schedules/slots', { params: { path: { venueId } }, body: input }))).created;
}

/** The schedule with its live seat map (public endpoint; carries each seat's blocked flag). */
export async function getScheduleDetail(id: string): Promise<ScheduleDetail> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/schedules/{id}', { params: { path: { id } } }));
  if (error !== undefined || !response.ok || data === undefined) throw toApiError(error, response.status);
  return data;
}

/** Takes seats out of sale (or back in); seats a customer holds or bought come back in skipped. */
export async function setSeatsBlocked(venueId: string, scheduleId: string, seatIds: string[], blocked: boolean): Promise<BlockSeatsResult> {
  const { data, error, response } = await withRefresh(() =>
    api.PATCH('/api/v1/venues/{venueId}/schedules/{scheduleId}/seats', { params: { path: { venueId, scheduleId } }, body: { seatIds, blocked } }),
  );
  if (error !== undefined || !response.ok || data === undefined) throw toApiError(error, response.status);
  return data;
}
