import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Payout, RevenueReport } from '@druk/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RevenuePage } from './RevenuePage';

const VENUE_ID = '01936b2c-0000-7000-8000-0000000000aa';
const REPORT: RevenueReport = {
  from: '2026-10-31T18:00:00.000Z',
  to: '2026-11-30T18:00:00.000Z',
  totals: [{ currency: 'BTN', gross: 600_000, refunds: 30_000, platformFee: 46_800, venueNet: 523_200, paymentCount: 20 }],
  venues: [{ venueId: VENUE_ID, venueName: 'Lugar Cinema', currency: 'BTN', gross: 600_000, refunds: 30_000, platformFee: 46_800, venueNet: 523_200, paymentCount: 20 }],
};
const PAYOUT: Payout = {
  id: '01936b2c-0000-7000-8000-000000000001',
  venueId: VENUE_ID,
  venueName: 'Lugar Cinema',
  periodStart: '2026-10-31T18:00:00.000Z',
  periodEnd: '2026-11-30T18:00:00.000Z',
  currency: 'BTN',
  gross: 600_000,
  refunds: 30_000,
  platformFee: 46_800,
  netAmount: 523_200,
  paymentCount: 20,
  status: 'PENDING',
  reference: null,
  paidAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
};

type Call = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown> | null };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub({ overlap = false } = {}): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      const url = new URL(req.url);
      const text = await req.text();
      const call = { method: req.method, path: url.pathname, query: url.searchParams, body: text ? JSON.parse(text) : null };
      calls.push(call);
      if (call.path === '/api/v1/admin/revenue') return json(REPORT);
      if (call.path === '/api/v1/admin/payments/mismatches') {
        return json({
          items: [{ paymentId: '01936b2c-0000-7000-8000-000000000009', bookingId: '01936b2c-0000-7000-8000-000000000008', venueId: VENUE_ID, venueName: 'Lugar Cinema', method: 'STRIPE', status: 'PENDING', expectedAmount: 30_000, expectedCurrency: 'BTN', reportedAmount: 100, reportedCurrency: 'BTN', transactionRef: 'pi_123', detectedAt: '2026-12-01T10:00:00.000Z' }],
          nextCursor: null,
        });
      }
      if (call.path === '/api/v1/admin/payouts' && call.method === 'GET') {
        return json({ items: url.searchParams.get('status') === 'PENDING' ? [PAYOUT] : [], nextCursor: null });
      }
      if (call.path === '/api/v1/admin/payouts' && call.method === 'POST') {
        return overlap
          ? json({ statusCode: 409, message: 'A payout already covers part of this period', errorCode: 'PAYOUT_OVERLAP', requestId: 'r' }, 409)
          : json(PAYOUT, 201);
      }
      if (call.path === `/api/v1/admin/payouts/${PAYOUT.id}/paid`) return json({ ...PAYOUT, status: 'PAID', reference: call.body!.reference, paidAt: '2026-12-02T00:00:00.000Z' });
      return json({}, 404);
    }),
  );
  return calls;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RevenuePage />
    </QueryClientProvider>,
  );
}

const chooseMonth = async (month: string) => fireEvent.change(await screen.findByLabelText('Month'), { target: { value: month } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('RevenuePage', () => {
  it('asks for the Bhutan-time month and shows platform totals', async () => {
    const calls = stub();
    renderPage();
    await chooseMonth('2026-11');
    const totals = within(await screen.findByRole('region', { name: 'Totals BTN' }));
    expect(totals.getByText('Nu 6,000')).toBeInTheDocument();
    expect(totals.getByText('Nu 468')).toBeInTheDocument();
    expect(totals.getByText('Nu 5,232')).toBeInTheDocument();
    // The month view (and the 6-month trend) ask by Bhutan-time month boundaries.
    const windows = calls.filter((c) => c.path === '/api/v1/admin/revenue').map((c) => `${c.query.get('from')}/${c.query.get('to')}`);
    expect(windows).toContain('2026-10-31T18:00:00.000Z/2026-11-30T18:00:00.000Z');
  });

  it('creates a venue statement for an ended month, and reports an overlap', async () => {
    const calls = stub();
    renderPage();
    await chooseMonth('2026-11');
    fireEvent.click(await screen.findByRole('button', { name: 'Create statement' }));
    expect(await screen.findByText('Statement for Lugar Cinema: Nu 5,232 to pay')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      venueId: VENUE_ID,
      currency: 'BTN',
      periodStart: '2026-10-31T18:00:00.000Z',
      periodEnd: '2026-11-30T18:00:00.000Z',
    });
    cleanup();

    stub({ overlap: true });
    renderPage();
    await chooseMonth('2026-11');
    fireEvent.click(await screen.findByRole('button', { name: 'Create statement' }));
    expect(await screen.findByText('A payout already covers part of this period')).toBeInTheDocument();
  });

  it('lists payment mismatches with expected and reported amounts', async () => {
    stub();
    renderPage();
    const card = within(await screen.findByRole('region', { name: 'Payment mismatches' }));
    expect(await card.findByText('reported Nu 1')).toBeInTheDocument();
    expect(card.getByText(/expected Nu 300/)).toBeInTheDocument();
    expect(card.getByText(/STRIPE · pi_123/)).toBeInTheDocument();
  });

  it('offers no statement before the month has ended', async () => {
    stub();
    renderPage();
    await chooseMonth('2099-01');
    expect(await screen.findByText('Statements can be created once the month has ended.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create statement' })).not.toBeInTheDocument();
  });

  it('records the bank reference when a statement is paid', async () => {
    const calls = stub();
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Mark paid…' }));
    const form = within(screen.getByRole('form', { name: 'Mark Lugar Cinema paid' }));
    fireEvent.click(form.getByRole('button', { name: 'Mark paid' }));
    expect(await screen.findByText('Enter the bank transfer reference')).toBeInTheDocument();
    fireEvent.change(form.getByLabelText('Bank transfer reference'), { target: { value: 'BOB-TRX-42' } });
    fireEvent.click(form.getByRole('button', { name: 'Mark paid' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ reference: 'BOB-TRX-42' }));
  });
});
