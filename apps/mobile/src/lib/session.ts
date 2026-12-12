import { type AuthTokens, authTokensSchema, errorResponseSchema, type LoginInput, type PublicUser, type RegisterInput } from '@druk/shared';
import { createApiClient } from '@druk/shared/api';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from './api';

/**
 * Mobile session. The refresh token lives only in the device keystore (expo-secure-store); the short-lived
 * access token lives only in memory. Every call goes through withRefresh, which rotates once on a 401.
 */
export const REFRESH_KEY = 'druk.refreshToken';

/** An API error carrying the server's errorCode (the UI translates codes, never server messages). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly errorCode: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function toApiError(body: unknown, status: number): ApiError {
  const parsed = errorResponseSchema.safeParse(body);
  if (parsed.success) return new ApiError(parsed.data.message, parsed.data.errorCode, status);
  return new ApiError('Request failed', status === 0 ? 'NETWORK' : 'INTERNAL_ERROR', status);
}

let accessToken: string | null = null;
let currentUser: PublicUser | null = null;
const listeners = new Set<() => void>();

export const api = createApiClient({
  baseUrl: API_URL,
  getAccessToken: () => accessToken,
  // Late-bound so tests see the current global fetch.
  fetch: (input) => globalThis.fetch(input),
});

function setUser(user: PublicUser | null): void {
  currentUser = user;
  for (const l of listeners) l();
}

/** For useSyncExternalStore. */
export const getUser = (): PublicUser | null => currentUser;
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function keep(tokens: AuthTokens): Promise<PublicUser> {
  accessToken = tokens.accessToken;
  await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken);
  setUser(tokens.user);
  return tokens.user;
}

async function forget(): Promise<void> {
  accessToken = null;
  await SecureStore.deleteItemAsync(REFRESH_KEY);
  setUser(null);
}

/** Wraps network failures (offline, DNS) as ApiError NETWORK so screens can show a calm retry message. */
async function call<T extends { response: Response }>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch {
    throw new ApiError('Network unavailable', 'NETWORK', 0);
  }
}

let refreshing: Promise<boolean> | null = null;

/**
 * Rotates the refresh token. Concurrent callers share one request (reusing a rotated token revokes the family).
 * A rejected token signs the user out; a network failure keeps the stored token for the next try.
 */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!refreshToken) return false;
    try {
      const { data, response } = await api.POST('/api/v1/auth/refresh', { body: { refreshToken } });
      if (response.ok && data) {
        await keep(authTokensSchema.parse(data));
        return true;
      }
      if (response.status === 401 || response.status === 400) await forget();
      return false;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Runs a call; on 401 refreshes once and retries. */
export async function withRefresh<T extends { response: Response }>(run: () => Promise<T>): Promise<T> {
  const first = await call(run);
  if (first.response.status !== 401) return first;
  return (await refreshSession()) ? call(run) : first;
}

/** On app start: signs back in from the stored refresh token. Offline keeps the user signed out until it works. */
export async function restoreSession(): Promise<PublicUser | null> {
  await refreshSession();
  return currentUser;
}

export async function signIn(input: LoginInput): Promise<PublicUser> {
  const { data, error, response } = await call(() => api.POST('/api/v1/auth/login', { body: input }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return keep(authTokensSchema.parse(data));
}

/** 202 whether or not the email is new (no account enumeration); the verify link arrives by email. */
export async function register(input: RegisterInput): Promise<void> {
  const { error, response } = await call(() => api.POST('/api/v1/auth/register', { body: input }));
  if (!response.ok) throw toApiError(error, response.status);
}

export async function resendVerification(email: string): Promise<void> {
  const { error, response } = await call(() => api.POST('/api/v1/auth/resend-verification', { body: { email } }));
  if (!response.ok) throw toApiError(error, response.status);
}

export async function forgotPassword(email: string): Promise<void> {
  const { error, response } = await call(() => api.POST('/api/v1/auth/forgot-password', { body: { email } }));
  if (!response.ok) throw toApiError(error, response.status);
}

/** Revokes the refresh token on the server when reachable; the device forgets it either way. */
/** Work that needs the session one last time (e.g. dropping this device's push token). Failures never block sign-out. */
const signOutHooks: (() => Promise<void>)[] = [];
export function beforeSignOut(hook: () => Promise<void>): void {
  signOutHooks.push(hook);
}

export async function signOut(): Promise<void> {
  await Promise.all(signOutHooks.map((h) => h().catch(() => undefined)));
  const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
  if (refreshToken) await api.POST('/api/v1/auth/logout', { body: { refreshToken } }).catch(() => undefined);
  await forget();
}
