import { pushTarget, registerForPush, unregisterPush } from './push';
import { signOut } from './session';

const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { eas: { projectId: 'proj-1' } } } } }));
const mockPermissions = { status: 'granted', canAskAgain: true };
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => mockPermissions),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[abcdefghij123]' })),
  setNotificationChannelAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
  AndroidImportance: { DEFAULT: 3 },
}));

const json = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  jest.restoreAllMocks();
  mockStore.clear();
  mockPermissions.status = 'granted';
});

describe('push', () => {
  it('registers the device token with the account and drops it on sign-out', async () => {
    const calls: { method: string; path: string; body: unknown }[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const req = input as Request;
      const text = await req.text();
      calls.push({ method: req.method, path: new URL(req.url).pathname, body: text ? JSON.parse(text) : null });
      return json(null, 204);
    });
    expect(await registerForPush()).toBe('ExponentPushToken[abcdefghij123]');
    expect(calls[0]).toMatchObject({ method: 'POST', path: '/api/v1/users/me/push-token', body: { expoToken: 'ExponentPushToken[abcdefghij123]' } });

    await signOut();
    expect(calls.find((c) => c.method === 'DELETE')).toMatchObject({ path: '/api/v1/users/me/push-token', body: { expoToken: 'ExponentPushToken[abcdefghij123]' } });
    expect(mockStore.has('push-token')).toBe(false);
  });

  it('stays off when permission is refused', async () => {
    mockPermissions.status = 'denied';
    const fetch = jest.spyOn(globalThis, 'fetch');
    expect(await registerForPush()).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    await unregisterPush(); // nothing saved: no call
    expect(fetch).not.toHaveBeenCalled();
  });

  it('maps push data to the same screens as the Notifications tab', () => {
    expect(pushTarget({ screen: 'booking', bookingId: 'b1', type: 'BOOKING_CONFIRMED' })).toEqual({ pathname: '/booking/[id]', params: { id: 'b1' } });
    expect(pushTarget({ screen: 'booking' })).toBeNull();
    expect(pushTarget(null)).toBeNull();
  });
});
