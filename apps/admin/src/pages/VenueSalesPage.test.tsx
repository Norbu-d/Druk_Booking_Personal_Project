import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { OwnVenue, Payout, VenueBooking } from '@druk/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VenueSalesPage } from './VenueSalesPage';

const VENUE_ID = '01936b2c-0000-7000-8000-0000000000aa';
const VENUE = {
  id: VENUE_ID,
  venueType: 'CINEMA',
  name: 'Lugar Cinema',
  description: null,
  location: 'Norzin Lam',
  city: 'Thimphu',
  country: 'BT',
  timezone: 'Asia/Thimphu',
  currency: 'BTN',
  phone: '+97517000000',
  email: 'owner@lugar.bt',
  coverImageUrl: null,
  refundPolicy: [{ hoursBefore: 24, percent: 100 }],
  status: 'APPROVED',
  submittedAt: null,
  rejectionReason: null,
  approvedAt: null,
  commissionRateBps: 800,
  documents: [],
  createdAt: '2026-12-01T00:00:00.000Z',
} satisfies OwnVenue;
const BOOKING: VenueBooking = {
  id: '01936b2c-0000-7000-8000-0000000000d1',
  scheduleId: '01936b2c-0000-7000-8000-0000000000c1',
  title: 'Chang Khorlo',
  startTime: '2027-01-10T12:30:00.000Z',
  seats: ['A1', 'A2'],
  customerName: 'Pema Wangmo',
  bookingStatus: 'CANCELLED',
  paymentStatus: 'REFUNDED',
  totalAmount: 60_000,
  venueAmount: 55_200,
  refundAmount: 30_000,
  currency: 'BTN',
  qrUsedAt: null,
  createdAt: '2027-01-05T00:00:00.000Z',
};
const PAYOUT: Payout = {
  id: '01936b2c-0000-7000-8000-0000000000e1',
  venueId: VENUE_ID,
  venueName: 'Lugar Cinema',
  periodStart: '2026-11-30T18:00:00.000Z',
  periodEnd: '2026-12-31T18:00:00.000Z',
  currency: 'BTN',
  gross: 1_000_000,
  refunds: 0,
  platformFee: 80_000,
  netAmount: 920_000,
  paymentCount: 12,
  status: 'PAID',
  reference: 'BOB-7781',
  paidAt: '2027-01-03T04:00:00.000Z',
  createdAt: '2027-01-01T04:00:00.000Z',
};
const REPORT = {
  from: '2026-11-30T18:00:00.000Z',
  to: '2026-12-31T18:00:00.000Z',
  totals: [{ currency: 'BTN', gross: 1_000_000, refunds: 0, platformFee: 80_000, venueNet: 920_000, paymentCount: 12 }],
  venues: [],
};

type Call = { path: string; query: URLSearchParams };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(venue: OwnVenue = VENUE): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL((input as Request).url);
      calls.push({ path: url.pathname, query: url.searchParams });
      const base = `/api/v1/venues/${VENUE_ID}`;
      if (url.pathname === '/api/v1/venues/mine') return json(venue);
      if (url.pathname === `${base}/revenue`) return json(REPORT);
      if (url.pathname === `${base}/payouts`) return json({ items: [PAYOUT], nextCursor: null });
      if (url.pathname === `${base}/bookings`) {
        const status = url.searchParams.get('status');
        if (!url.searchParams.get('cursor') && !status) return json({ items: [BOOKING], nextCursor: BOOKING.id });
        if (status === 'CONFIRMED') return json({ items: [], nextCursor: null });
        return json({ items: [{ ...BOOKING, id: '01936b2c-0000-7000-8000-0000000000d2', customerName: 'Karma Dorji', bookingStatus: 'COMPLETED', paymentStatus: 'SUCCEEDED', refundAmount: 0, qrUsedAt: '2027-01-10T12:20:00.000Z' }], nextCursor: null });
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
      <VenueSalesPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('VenueSalesPage', () => {
  it('shows month earnings, bookings in venue time and paid statements', async () => {
    const calls = stub();
    renderPage();
    const sales = await screen.findByRole('region', { name: 'Sales BTN' });
    expect(sales).toHaveTextContent('Nu 9,200');
    expect(await screen.findByText('Chang Khorlo · 10 Jan 2027 18:30')).toBeInTheDocument();
    expect(screen.getByText('Pema Wangmo · A1, A2')).toBeInTheDocument();
    expect(screen.getByText(/refunded Nu 300/)).toBeInTheDocument();
    expect(await screen.findByText(/Paid 3 Jan 2027 · BOB-7781/)).toBeInTheDocument();
    const revenue = calls.find((c) => c.path.endsWith('/revenue'))!;
    expect(Date.parse(revenue.query.get('to')!) - Date.parse(revenue.query.get('from')!)).toBeGreaterThan(27 * 86_400_000);
  });

  it('filters by status and follows the cursor', async () => {
    const calls = stub();
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Admitted 18:20')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/bookings') && c.query.get('cursor') === BOOKING.id)).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: 'Confirmed' }));
    expect(await screen.findByText('No bookings yet.')).toBeInTheDocument();
    await waitFor(() => expect(calls.some((c) => c.query.get('status') === 'CONFIRMED')).toBe(true));
  });

  it('waits for approval before showing sales', async () => {
    stub({ ...VENUE, status: 'PENDING' });
    renderPage();
    expect(await screen.findByText('Sales appear once your venue is approved and active.')).toBeInTheDocument();
  });
});
