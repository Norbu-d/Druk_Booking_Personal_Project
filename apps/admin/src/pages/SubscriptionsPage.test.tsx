import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { VenueSubscriptionDetail } from '@druk/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SubscriptionsPage } from './SubscriptionsPage';

const VENUE_ID = '01936b2c-0000-7000-8000-0000000000aa';
const RECORD_ID = '01936b2c-0000-7000-8000-000000000001';
const DETAIL: VenueSubscriptionDetail = {
  venueId: VENUE_ID,
  venueName: 'Changlimithang Futsal',
  state: 'PAST_DUE',
  paidUntil: '2026-11-15T00:00:00.000Z',
  monthlyFee: 20_000,
  records: [
    {
      id: RECORD_ID,
      venueId: VENUE_ID,
      periodStart: '2026-10-15T00:00:00.000Z',
      periodEnd: '2026-11-15T00:00:00.000Z',
      amount: 20_000,
      currency: 'BTN',
      reference: 'BOB-001',
      status: 'ACTIVE',
      paidAt: '2026-10-15T00:00:00.000Z',
    },
  ],
};

type Call = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown> | null };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      const url = new URL(req.url);
      const text = await req.text();
      const call = { method: req.method, path: url.pathname, query: url.searchParams, body: text ? JSON.parse(text) : null };
      calls.push(call);
      if (call.path === '/api/v1/admin/subscriptions') {
        const { records: _records, ...summary } = DETAIL;
        return json({ items: url.searchParams.get('state') === 'PAST_DUE' ? [summary] : [], nextCursor: null });
      }
      if (call.path === `/api/v1/admin/venues/${VENUE_ID}/subscription`) return json(DETAIL);
      if (call.path === `/api/v1/admin/venues/${VENUE_ID}/subscription/payments`) {
        return json({ ...DETAIL.records[0], id: '01936b2c-0000-7000-8000-000000000002', periodStart: '2026-12-12T00:00:00.000Z', periodEnd: '2027-02-12T00:00:00.000Z', reference: call.body!.reference }, 201);
      }
      if (call.path === `/api/v1/admin/subscriptions/${RECORD_ID}/void`) return json({ ...DETAIL.records[0], status: 'CANCELLED' });
      return json({}, 404);
    }),
  );
  return calls;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SubscriptionsPage />
    </QueryClientProvider>,
  );
}

async function openVenue() {
  fireEvent.click(await screen.findByRole('button', { name: /Changlimithang Futsal/ }));
  return within(await screen.findByRole('region', { name: 'Venue subscription' }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SubscriptionsPage', () => {
  it('opens on overdue venues with when they were paid until', async () => {
    const calls = stub();
    renderPage();
    const button = await screen.findByRole('button', { name: /Changlimithang Futsal/ });
    expect(within(button).getByText('Overdue')).toBeInTheDocument();
    expect(within(button).getByText('Paid until 15 Nov 2026')).toBeInTheDocument();
    expect(calls[0]!.query.get('state')).toBe('PAST_DUE');
    fireEvent.click(screen.getByRole('tab', { name: 'Never paid' }));
    expect(await screen.findByText('No venues here.')).toBeInTheDocument();
  });

  it('records months paid with the default fee and the reference', async () => {
    const calls = stub();
    renderPage();
    const panel = await openVenue();
    fireEvent.change(panel.getByLabelText('Months paid'), { target: { value: '2' } });
    expect(panel.getByText(/Leave the amount empty for Nu 400/)).toBeInTheDocument();
    fireEvent.click(panel.getByRole('button', { name: 'Record payment' }));
    expect(await panel.findByText('Enter the transfer or receipt reference')).toBeInTheDocument();
    fireEvent.change(panel.getByLabelText('Reference'), { target: { value: 'BOB-002' } });
    fireEvent.click(panel.getByRole('button', { name: 'Record payment' }));
    expect(await panel.findByText(/Recorded: 12 Dec 2026 to 12 Feb 2027/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ months: 2, reference: 'BOB-002' });
  });

  it('voids a mistaken record with a reason', async () => {
    const calls = stub();
    renderPage();
    await openVenue();
    const payments = within(screen.getByRole('region', { name: 'Payments' }));
    fireEvent.click(payments.getByRole('button', { name: 'Void…' }));
    const form = within(payments.getByRole('form', { name: 'Void record' }));
    fireEvent.change(form.getByLabelText('Why is this record wrong?'), { target: { value: 'Entered for the wrong venue' } });
    fireEvent.click(form.getByRole('button', { name: 'Void' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ reason: 'Entered for the wrong venue' }));
  });
});
