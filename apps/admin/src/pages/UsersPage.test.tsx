import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AdminUser } from '@druk/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UsersPage } from './UsersPage';

const PEMA: AdminUser = {
  id: '01936b2c-0000-7000-8000-0000000000f1',
  fullName: 'Pema Wangmo',
  email: 'pema@example.bt',
  phone: '+97517112233',
  role: 'USER',
  isVerified: true,
  suspendedAt: null,
  venueName: null,
  createdAt: '2026-12-01T00:00:00.000Z',
};
const ROOT: AdminUser = { ...PEMA, id: '01936b2c-0000-7000-8000-0000000000f2', fullName: 'Root Admin', email: 'root@example.bt', phone: null, role: 'SUPER_ADMIN' };

type Call = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown> | null };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(): Call[] {
  const calls: Call[] = [];
  let pema = PEMA;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      const url = new URL(req.url);
      const text = await req.text();
      const call = { method: req.method, path: url.pathname, query: url.searchParams, body: text ? JSON.parse(text) : null };
      calls.push(call);
      if (call.path === '/api/v1/admin/users') return json({ items: call.query.get('role') === 'SUPER_ADMIN' ? [ROOT] : [pema, ROOT], nextCursor: null });
      if (call.path === `/api/v1/admin/users/${PEMA.id}/suspend`) {
        pema = { ...pema, suspendedAt: '2026-12-12T08:00:00.000Z' };
        return json(pema);
      }
      if (call.path === `/api/v1/admin/users/${PEMA.id}/reactivate`) {
        pema = { ...pema, suspendedAt: null };
        return json(pema);
      }
      return json({ statusCode: 404, message: 'not stubbed', errorCode: 'NOT_FOUND', requestId: 'r' }, 404);
    }),
  );
  return calls;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <UsersPage />
    </QueryClientProvider>,
  );
}

const row = async (name: string) => (await screen.findByText(name)).closest('li')!;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('UsersPage', () => {
  it('searches by text and role and never offers to suspend a super admin', async () => {
    const calls = stub();
    renderPage();
    expect(within(await row('Root Admin')).queryByRole('button', { name: 'Suspend…' })).toBeNull();
    expect(within(await row('Pema Wangmo')).getByText('pema@example.bt · +97517112233')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'p' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Type at least 2 characters.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: ' pema ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'SUPER_ADMIN' } });
    await waitFor(() => expect(calls.some((c) => c.query.get('q') === 'pema' && c.query.get('role') === 'SUPER_ADMIN')).toBe(true));
    await waitFor(() => expect(screen.queryByText('Pema Wangmo')).toBeNull());
  });

  it('suspends with a reason, then reactivates', async () => {
    const calls = stub();
    renderPage();
    fireEvent.click(within(await row('Pema Wangmo')).getByRole('button', { name: 'Suspend…' }));
    const form = screen.getByRole('form', { name: 'Suspend Pema Wangmo' });
    fireEvent.click(within(form).getByRole('button', { name: 'Suspend account' }));
    expect(await screen.findByText(/at least 5 characters/)).toBeInTheDocument();

    fireEvent.change(within(form).getByLabelText('Reason (audit log only)'), { target: { value: 'Fraudulent chargebacks' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Suspend account' }));
    expect(await screen.findByText('Pema Wangmo is suspended')).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/suspend'))?.body).toEqual({ reason: 'Fraudulent chargebacks' });
    expect(await screen.findByText('Suspended 12 Dec 2026')).toBeInTheDocument();

    fireEvent.click(within(await row('Pema Wangmo')).getByRole('button', { name: 'Reactivate' }));
    expect(await screen.findByText('Pema Wangmo can sign in again')).toBeInTheDocument();
  });
});
