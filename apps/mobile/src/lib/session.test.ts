import * as SecureStore from 'expo-secure-store';
import { getUser, REFRESH_KEY, refreshSession, restoreSession, signIn, signOut, withRefresh, api } from './session';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

const USER = {
  id: '01936b2c-0000-7000-8000-000000000001',
  fullName: 'Pema Wangmo',
  email: 'pema@example.bt',
  phone: null,
  role: 'USER',
  isVerified: true,
  avatarUrl: null,
  createdAt: '2026-12-01T00:00:00.000Z',
};
const tokens = (n: number) => ({ accessToken: `access-${n}`, expiresIn: 900, refreshToken: `refresh-token-${n}`.padEnd(40, 'x'), user: USER });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Seen = { path: string; auth: string | null; body: unknown };
function stubFetch(handler: (path: string, body: Record<string, unknown> | null, auth: string | null) => Response | Promise<Response>): Seen[] {
  const seen: Seen[] = [];
  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const req = input as Request;
    const text = await req.text();
    const body = text ? JSON.parse(text) : null;
    const path = new URL(req.url).pathname;
    const auth = req.headers.get('Authorization');
    seen.push({ path, auth, body });
    return handler(path, body, auth);
  });
  return seen;
}

afterEach(async () => {
  jest.restoreAllMocks();
  await SecureStore.deleteItemAsync(REFRESH_KEY);
});

describe('mobile session', () => {
  it('signs in, keeps the refresh token in the keystore and sends the access token', async () => {
    const seen = stubFetch((path) => (path.endsWith('/auth/login') ? json(tokens(1)) : json(USER)));
    await expect(signIn({ email: 'pema@example.bt', password: 'correct-horse' })).resolves.toEqual(USER);
    expect(await SecureStore.getItemAsync(REFRESH_KEY)).toBe(tokens(1).refreshToken);
    expect(getUser()).toEqual(USER);
    await withRefresh(() => api.GET('/api/v1/users/me'));
    expect(seen.at(-1)).toMatchObject({ path: '/api/v1/users/me', auth: 'Bearer access-1' });
  });

  it('turns a server error into its errorCode', async () => {
    stubFetch(() => json({ statusCode: 403, errorCode: 'EMAIL_NOT_VERIFIED', message: 'Verify', requestId: 'r' }, 403));
    await expect(signIn({ email: 'pema@example.bt', password: 'x' })).rejects.toMatchObject({ errorCode: 'EMAIL_NOT_VERIFIED', status: 403 });
  });

  it('reports NETWORK when the device is offline', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    await expect(signIn({ email: 'pema@example.bt', password: 'x' })).rejects.toMatchObject({ errorCode: 'NETWORK' });
  });

  it('refreshes once on a 401 and retries, sharing one refresh between callers', async () => {
    await SecureStore.setItemAsync(REFRESH_KEY, tokens(1).refreshToken);
    let refreshes = 0;
    const seen = stubFetch((path, _body, auth) => {
      if (path.endsWith('/auth/refresh')) {
        refreshes += 1;
        return json(tokens(2));
      }
      return auth === 'Bearer access-2' ? json(USER) : json({ statusCode: 401, errorCode: 'UNAUTHORIZED', message: 'x', requestId: 'r' }, 401);
    });
    const [a, b] = await Promise.all([withRefresh(() => api.GET('/api/v1/users/me')), withRefresh(() => api.GET('/api/v1/users/me'))]);
    expect([a.response.status, b.response.status]).toEqual([200, 200]);
    expect(refreshes).toBe(1);
    expect(seen.find((s) => s.path.endsWith('/auth/refresh'))?.body).toEqual({ refreshToken: tokens(1).refreshToken });
    expect(await SecureStore.getItemAsync(REFRESH_KEY)).toBe(tokens(2).refreshToken);
  });

  it('signs out when the refresh token is rejected, but keeps it when offline', async () => {
    await SecureStore.setItemAsync(REFRESH_KEY, tokens(1).refreshToken);
    jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(refreshSession()).resolves.toBe(false);
    expect(await SecureStore.getItemAsync(REFRESH_KEY)).toBe(tokens(1).refreshToken);

    stubFetch(() => json({ statusCode: 401, errorCode: 'INVALID_TOKEN', message: 'x', requestId: 'r' }, 401));
    await expect(restoreSession()).resolves.toBeNull();
    expect(await SecureStore.getItemAsync(REFRESH_KEY)).toBeNull();
  });

  it('signs out on the server and forgets the token even when the server is unreachable', async () => {
    await SecureStore.setItemAsync(REFRESH_KEY, tokens(1).refreshToken);
    const seen = stubFetch(() => new Response(null, { status: 204 }));
    await signOut();
    expect(seen[0]).toMatchObject({ path: '/api/v1/auth/logout', body: { refreshToken: tokens(1).refreshToken } });
    expect(getUser()).toBeNull();

    await SecureStore.setItemAsync(REFRESH_KEY, tokens(1).refreshToken);
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    await signOut();
    expect(await SecureStore.getItemAsync(REFRESH_KEY)).toBeNull();
  });
});
