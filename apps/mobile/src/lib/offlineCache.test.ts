import { createOfflinePersister, shouldKeepOffline, shouldRetry } from './offlineCache';
import { ApiError } from './session';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() } }));

const query = (key: string, status: 'success' | 'error' | 'pending' = 'success') => ({ queryKey: [key, 'x'], state: { status } }) as never;

describe('offline cache', () => {
  it('keeps only successful public answers', () => {
    expect(shouldKeepOffline(query('venues'))).toBe(true);
    expect(shouldKeepOffline(query('movie'))).toBe(true);
    expect(shouldKeepOffline(query('venues', 'error'))).toBe(false);
    for (const personal of ['my-bookings', 'booking', 'notifications', 'support-tickets']) expect(shouldKeepOffline(query(personal))).toBe(false);
  });

  it('retries network drops and server faults quietly, never deliberate answers', () => {
    expect(shouldRetry(0, new ApiError('x', 'NETWORK', 0))).toBe(true);
    expect(shouldRetry(1, new ApiError('x', 'INTERNAL_ERROR', 503))).toBe(true);
    expect(shouldRetry(2, new ApiError('x', 'NETWORK', 0))).toBe(false);
    expect(shouldRetry(0, new ApiError('x', 'VENUE_NOT_FOUND', 404))).toBe(false);
    expect(shouldRetry(0, new Error('boom'))).toBe(false);
  });

  it('builds a device persister when storage exists', () => {
    expect(createOfflinePersister()).not.toBeNull();
  });
});
