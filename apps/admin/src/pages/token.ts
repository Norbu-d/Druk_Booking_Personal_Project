let taken: { path: string; token: string | null } | null = null;

/**
 * Reads ?token= from the email link once, then removes it from the address bar and history,
 * so the token is not kept in history, bookmarks or screenshots. Idempotent per path:
 * React StrictMode calls state initializers twice.
 */
export function takeTokenFromUrl(): string | null {
  const url = new URL(window.location.href);
  if (taken?.path === url.pathname) return taken.token;
  const token = url.searchParams.get('token');
  if (token) {
    url.searchParams.delete('token');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  taken = { path: url.pathname, token };
  return token;
}

/** Test-only reset. */
export function resetTakenToken(): void {
  taken = null;
}
