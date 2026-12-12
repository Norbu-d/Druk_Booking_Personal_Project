import { type PublicUser, WEB_SESSION } from '@druk/shared';
import { createApiClient } from '@druk/shared/api';
import { ApiError, toApiError } from './api';

/**
 * Admin browser session. Tokens live only in httpOnly cookies set by /auth/web/*; this code never sees them.
 * Calls go to our own origin (Vercel rewrite in production, Vite proxy in dev), so the cookies are first-party.
 * Unsafe requests echo the JS-readable CSRF cookie in a header (double submit).
 */
const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function readCsrfCookie(): string | undefined {
  for (const part of document.cookie.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === WEB_SESSION.csrfCookie) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

export const api = createApiClient({
  baseUrl: window.location.origin,
  // Late-bound so tests (and anything wrapping fetch) see the current global.
  fetch: (input) => globalThis.fetch(input),
});

api.use({
  onRequest({ request }) {
    const csrf = readCsrfCookie();
    if (UNSAFE.has(request.method) && csrf) request.headers.set(WEB_SESSION.csrfHeader, csrf);
    return request;
  },
});

let refreshing: Promise<boolean> | null = null;

/** Rotates the session cookies. Concurrent callers share one request (a reused refresh token revokes the family). */
export function refreshSession(): Promise<boolean> {
  refreshing ??= api
    .POST('/api/v1/auth/web/refresh')
    .then(({ response }) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Runs a call; on 401 (access cookie expired) refreshes once and retries. */
export async function withRefresh<T extends { response: Response }>(call: () => Promise<T>): Promise<T> {
  const first = await call();
  if (first.response.status !== 401) return first;
  return (await refreshSession()) ? call() : first;
}

/** The signed-in user, or null when there is no session. */
export async function getSessionUser(): Promise<PublicUser | null> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/users/me'));
  if (response.status === 401) return null;
  if (error || !data) throw toApiError(error, response.status);
  return data;
}

export async function signIn(email: string, password: string): Promise<PublicUser> {
  const { data, error, response } = await api.POST('/api/v1/auth/web/login', { body: { email, password } });
  if (error || !data) throw toApiError(error, response.status);
  return data;
}

export async function signOut(): Promise<void> {
  const { error, response } = await api.POST('/api/v1/auth/web/logout');
  if (error && response.status !== 401) throw toApiError(error, response.status);
}

export { ApiError };

/** Sends a reset link if the account exists (the API answers the same either way). */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error, response } = await api.POST('/api/v1/auth/forgot-password', { body: { email } });
  if (error) throw toApiError(error, response.status);
}
