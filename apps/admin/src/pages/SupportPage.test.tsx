import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AdminSupportTicketDetail } from '@druk/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SupportPage } from './SupportPage';

const TICKET: AdminSupportTicketDetail = {
  id: '01936b2c-0000-7000-8000-0000000000a1',
  subject: 'Refund missing',
  status: 'OPEN',
  bookingId: '01936b2c-0000-7000-8000-0000000000d1',
  bookingTitle: 'Chang Khorlo',
  createdAt: '2026-12-12T04:00:00.000Z',
  updatedAt: '2026-12-12T04:00:00.000Z',
  customer: { id: '01936b2c-0000-7000-8000-0000000000c1', fullName: 'Pema Wangmo', email: 'pema@example.bt', phone: null },
  assignedToName: null,
  venueName: 'Lugar Cinema',
  body: 'My refund has not arrived yet.',
  messages: [],
};

type Call = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown> | null };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(): Call[] {
  const calls: Call[] = [];
  let ticket = TICKET;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      const url = new URL(req.url);
      const text = await req.text();
      const call = { method: req.method, path: url.pathname, query: url.searchParams, body: text ? JSON.parse(text) : null };
      calls.push(call);
      const base = `/api/v1/admin/support-tickets/${TICKET.id}`;
      if (call.path === '/api/v1/admin/support-tickets') {
        const { body: _b, messages: _m, ...summary } = ticket;
        return json({ items: call.query.get('status') === 'CLOSED' ? [] : [summary], nextCursor: null });
      }
      if (call.path === base) return json(ticket);
      if (call.path === `${base}/assign`) ticket = { ...ticket, status: 'IN_PROGRESS', assignedToName: 'Root Admin' };
      if (call.path === `${base}/replies`) {
        const reply = { id: '01936b2c-0000-7000-8000-0000000000e1', fromSupport: true, body: String(call.body!.body), createdAt: '2026-12-12T05:00:00.000Z', authorName: 'Root Admin' };
        ticket = { ...ticket, status: call.body!.resolve ? 'RESOLVED' : 'IN_PROGRESS', messages: [...ticket.messages, reply] };
      }
      if (call.path === `${base}/status`) ticket = { ...ticket, status: call.body!.status as AdminSupportTicketDetail['status'] };
      if (call.path.startsWith(base)) return json(ticket);
      return json({ statusCode: 404, message: 'not stubbed', errorCode: 'NOT_FOUND', requestId: 'r' }, 404);
    }),
  );
  return calls;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SupportPage />
    </QueryClientProvider>,
  );
}

const openTicket = async () => {
  fireEvent.click(await screen.findByRole('button', { name: /Refund missing/ }));
  return screen.findByRole('region', { name: 'Ticket Refund missing' });
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SupportPage', () => {
  it('opens a ticket from the queue, takes it and replies with resolve', async () => {
    const calls = stub();
    renderPage();
    const detail = await openTicket();
    expect(await within(detail).findByText('My refund has not arrived yet.')).toBeInTheDocument();
    expect(within(detail).getByText('Booking: Chang Khorlo at Lugar Cinema')).toBeInTheDocument();

    fireEvent.click(within(detail).getByRole('button', { name: 'Take ticket' }));
    expect(await within(detail).findByText('In progress · handled by Root Admin')).toBeInTheDocument();

    fireEvent.click(within(detail).getByRole('button', { name: 'Send reply' }));
    expect(await within(detail).findByText('Write a reply first.')).toBeInTheDocument();
    fireEvent.change(within(detail).getByLabelText('Reply to the customer'), { target: { value: 'The refund was sent today.' } });
    fireEvent.click(within(detail).getByRole('button', { name: 'Send reply' }));
    expect(await within(detail).findByText('Reply sent and ticket resolved')).toBeInTheDocument();
    expect(within(detail).getByText('The refund was sent today.')).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/replies'))?.body).toEqual({ body: 'The refund was sent today.', resolve: true });
    expect((within(detail).getByLabelText('Reply to the customer') as HTMLTextAreaElement).value).toBe('');
  });

  it('closes a ticket, hides the reply form and can reopen it', async () => {
    const calls = stub();
    renderPage();
    const detail = await openTicket();
    fireEvent.click(await within(detail).findByRole('button', { name: 'Close without reply' }));
    fireEvent.click(await within(detail).findByRole('button', { name: 'Reopen' }));
    await waitFor(() => expect(calls.filter((c) => c.path.endsWith('/status')).map((c) => c.body?.status)).toEqual(['CLOSED', 'OPEN']));
    expect(await within(detail).findByRole('form', { name: 'Reply' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Closed' }));
    expect(await screen.findByText('None.')).toBeInTheDocument();
    expect(calls.some((c) => c.query.get('status') === 'CLOSED')).toBe(true);
  });
});
