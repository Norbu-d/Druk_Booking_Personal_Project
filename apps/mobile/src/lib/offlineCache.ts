import type { Query } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { Persister } from '@tanstack/react-query-persist-client';
import Constants from 'expo-constants';
import { ApiError } from './session';

/**
 * Public answers kept on the device so recently viewed venues, films and showtimes open without a connection.
 * Never personal data (bookings, tickets, notifications): those stay in memory and go with sign-out.
 */
export const OFFLINE_KEYS = ['venues', 'venue', 'venue-schedules', 'now-showing', 'movie'] as const;
export const OFFLINE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** A new app version starts with an empty cache (response shapes may have changed). */
export const OFFLINE_BUSTER = Constants.expoConfig?.version ?? 'dev';

export function shouldKeepOffline(query: Pick<Query, 'queryKey' | 'state'>): boolean {
  return query.state.status === 'success' && (OFFLINE_KEYS as readonly unknown[]).includes(query.queryKey[0]);
}

/** One quiet retry for network drops, none for answers the server gave on purpose (404, 409...). */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return error instanceof ApiError && (error.errorCode === 'NETWORK' || error.status >= 500) && failureCount < 2;
}

/**
 * The device store, or null when this build lacks the native module (an older development client):
 * the app then simply runs without the offline cache instead of crashing.
 */
export function createOfflinePersister(): Persister | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-async-storage/async-storage');
    const storage = mod?.default ?? mod;
    if (typeof storage?.getItem !== 'function') return null;
    return createAsyncStoragePersister({
      storage,
      key: 'druk-offline-cache',
      throttleTime: 2000,
    });
  } catch {
    return null;
  }
}
