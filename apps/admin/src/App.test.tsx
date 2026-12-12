import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WEB_SESSION } from '@druk/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const ADMIN = {
  id: '01936b2c-0000-7000-8000-000000000001',
  fullName: 'Pema Dorji',
  email: 'pema@example.bt',
  phone: null,
  role: 'SUPER_ADMIN',
  venueId: null,
  emailVerifiedAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
};
const HEALTH = { status: 'ok', uptimeSeconds: 5, timestamp: new Date().toISOString() };
const UNAUTH = { statusCode: 401, message: 'Authentication required', errorCode: 'UNAUTHENTICATED', requestId: 'r' };

type Call = { method: string; path: string; headers: Headers; body: string | null };
type Handler = (call: Call) => Response | undefined;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** A fetch stub that records calls and answers from the first handler that returns a response. */
function stubApi(...handlers: Handler[]): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = input instanceof Request ? input : new Request(new URL(String(input), window.location.origin), init);
      const call = { method: req.method, path: new URL(req.url).pathname, headers: req.headers, body: await req.text() };
      calls.push(call);
      for (const h of handlers) {
        const res = h(call);
        if (res) return res;
      }
      return json({ ...UNAUTH, statusCode: 404, message: 'not stubbed' }, 404);
    }),
  );
  return calls;
}

const route =
  (method: string, path: string, respond: () => Response): Handler =>
  (c) =>
    c.method === method && c.path === path ? respond() : undefined;
const health = route('GET', '/api/v1/health', () => json(HEALTH));

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}

describe('App session', () => {
  beforeEach(() => {
    // jsdom refuses __Host-/Secure cookies over http, so present the CSRF cookie directly.
    Object.defineProperty(document, 'cookie', { configurable: true, get: () => `${WEB_SESSION.csrfCookie}=csrf-123; other=1` });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, 'cookie');
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('shows the dashboard for a signed-in admin', async () => {
    stubApi(route('GET', '/api/v1/users/me', () => json(ADMIN)), route('GET', '/api/v1/admin/venues', () => json({ items: [], nextCursor: null })), health);
    window.location.hash = '';
    renderApp();
    expect(await screen.findByText('Pema Dorji')).toBeInTheDocument();
    expect(screen.getByText('Super admin')).toBeInTheDocument();
    expect(await screen.findByText('No venues are waiting for review.')).toBeInTheDocument();
  });

  it('lands a venue admin on their venue and switches sections from the menu', async () => {
    const venueAdmin = { ...ADMIN, role: 'VENUE_ADMIN', venueId: '01936b2c-0000-7000-8000-0000000000aa' };
    const notFound = { ...UNAUTH, statusCode: 404, message: 'Venue not found', errorCode: 'VENUE_NOT_FOUND' };
    stubApi(route('GET', '/api/v1/users/me', () => json(venueAdmin)), route('GET', '/api/v1/venues/mine', () => json(notFound, 404)), health);
    window.location.hash = '';
    renderApp();
    expect(await screen.findByText('This account has no venue yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My venue' })).toHaveAttribute('aria-current', 'page');

    window.location.hash = '#/status';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(await screen.findByText('API online')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'System status' })).toHaveAttribute('aria-current', 'page');
    window.location.hash = '';
  });

  it('shows sign-in when there is no session, and signs in with cookies', async () => {
    let signedIn = false;
    const calls = stubApi(
      route('GET', '/api/v1/users/me', () => (signedIn ? json(ADMIN) : json(UNAUTH, 401))),
      route('POST', '/api/v1/auth/web/refresh', () => json(UNAUTH, 401)),
      route('POST', '/api/v1/auth/web/login', () => {
        signedIn = true;
        return json(ADMIN);
      }),
      health,
    );
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: ' pema@example.bt ' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'correct-horse' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Pema Dorji')).toBeInTheDocument();
    const login = calls.find((c) => c.path === '/api/v1/auth/web/login');
    expect(JSON.parse(login?.body ?? '{}')).toEqual({ email: 'pema@example.bt', password: 'correct-horse' });
  });

  it('shows a clear message on wrong credentials', async () => {
    stubApi(
      route('GET', '/api/v1/users/me', () => json(UNAUTH, 401)),
      route('POST', '/api/v1/auth/web/refresh', () => json(UNAUTH, 401)),
      route('POST', '/api/v1/auth/web/login', () => json({ ...UNAUTH, errorCode: 'INVALID_CREDENTIALS' }, 401)),
    );
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'pema@example.bt' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope-nope-nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.');
  });

  it('refreshes once on 401 and retries, sending the CSRF header', async () => {
    let fresh = false;
    const calls = stubApi(
      route('GET', '/api/v1/users/me', () => (fresh ? json(ADMIN) : json(UNAUTH, 401))),
      route('POST', '/api/v1/auth/web/refresh', () => {
        fresh = true;
        return json(ADMIN);
      }),
      health,
    );
    renderApp();
    expect(await screen.findByText('Pema Dorji')).toBeInTheDocument();
    const refreshes = calls.filter((c) => c.path === '/api/v1/auth/web/refresh');
    expect(refreshes).toHaveLength(1);
    expect(refreshes[0]?.headers.get(WEB_SESSION.csrfHeader)).toBe('csrf-123');
    expect(calls.find((c) => c.method === 'GET')?.headers.get(WEB_SESSION.csrfHeader)).toBeNull();
  });

  it('opens on the landing page and goes back to it from sign-in', async () => {
    stubApi(route('GET', '/api/v1/users/me', () => json(UNAUTH, 401)), route('POST', '/api/v1/auth/web/refresh', () => json(UNAUTH, 401)));
    renderApp();
    expect(await screen.findByRole('heading', { level: 1, name: /Book every seat/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Futsal courts' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Hourly slots per court');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByLabelText('Password')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to the home page' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Book every seat/ })).toBeInTheDocument();
  });

  it('signs out with the CSRF header and returns to the landing page', async () => {
    const calls = stubApi(
      route('GET', '/api/v1/users/me', () => json(ADMIN)),
      route('POST', '/api/v1/auth/web/logout', () => new Response(null, { status: 204 })),
      health,
    );
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/v1/auth/web/logout')?.headers.get(WEB_SESSION.csrfHeader)).toBe('csrf-123');
  });

  it('tells a non-admin account it has no access', async () => {
    stubApi(route('GET', '/api/v1/users/me', () => json({ ...ADMIN, role: 'USER' })));
    renderApp();
    expect(await screen.findByRole('alert')).toHaveTextContent('no admin access');
  });

  it('requests a password reset', async () => {
    const calls = stubApi(
      route('GET', '/api/v1/users/me', () => json(UNAUTH, 401)),
      route('POST', '/api/v1/auth/web/refresh', () => json(UNAUTH, 401)),
      route('POST', '/api/v1/auth/forgot-password', () => json({ status: 'accepted' }, 202)),
    );
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Forgot password?' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'pema@example.bt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('status')).toHaveTextContent('If an account exists for pema@example.bt');
    await waitFor(() => expect(calls.some((c) => c.path === '/api/v1/auth/forgot-password')).toBe(true));
  });
});
