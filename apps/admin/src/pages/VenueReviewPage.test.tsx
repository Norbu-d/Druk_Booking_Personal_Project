import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AdminVenue } from '@druk/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VenueReviewPage } from './VenueReviewPage';

const venue = (n: number, status: AdminVenue['status'], extra: Partial<AdminVenue> = {}): AdminVenue => ({
  id: `01936b2c-0000-7000-8000-${String(n).padStart(12, '0')}`,
  venueType: 'FUTSAL',
  name: `Venue ${n}`,
  description: null,
  location: 'Changlimithang',
  city: 'Thimphu',
  country: 'BT',
  timezone: 'Asia/Thimphu',
  currency: 'BTN',
  phone: '+97517000000',
  email: `v${n}@example.bt`,
  coverImageUrl: null,
  refundPolicy: [{ hoursBefore: 24, percent: 100 }],
  status,
  submittedAt: '2026-12-10T08:00:00.000Z',
  rejectionReason: null,
  approvedAt: null,
  commissionRateBps: 800,
  documents: [{ id: '01936b2c-0000-7000-8000-0000000000f1', kind: 'BUSINESS_LICENSE', contentType: 'image/jpeg', sizeBytes: 1000, createdAt: '2026-12-10T08:00:00.000Z' }],
  createdAt: '2026-12-09T08:00:00.000Z',
  owner: { id: '01936b2c-0000-7000-8000-0000000000e1', fullName: 'Tashi Dema', email: 'tashi@example.bt' },
  ...extra,
});

type Call = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown> | null };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(lists: Record<string, AdminVenue[][]>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      const url = new URL(req.url);
      const text = await req.text();
      const call = { method: req.method, path: url.pathname, query: url.searchParams, body: text ? JSON.parse(text) : null };
      calls.push(call);
      if (call.path === '/api/v1/admin/venues') {
        const pages = lists[url.searchParams.get('status') ?? 'PENDING'] ?? [[]];
        const i = url.searchParams.get('cursor') ? 1 : 0;
        return json({ items: pages[i] ?? [], nextCursor: i + 1 < pages.length ? pages[i]!.at(-1)!.id : null });
      }
      const m = /^\/api\/v1\/admin\/venues\/([^/]+)\/(approve|reject|suspend|reinstate)$/.exec(call.path);
      if (m && call.method === 'PATCH') return json(venue(1, 'APPROVED'));
      if (call.path.endsWith('/url')) return json({ statusCode: 503, message: 'Document storage is not configured', errorCode: 'STORAGE_UNAVAILABLE', requestId: 'r' }, 503);
      return json({}, 404);
    }),
  );
  return calls;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <VenueReviewPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('VenueReviewPage', () => {
  it('shows the review queue and a venue with its owner and missing documents', async () => {
    stub({ PENDING: [[venue(1, 'PENDING')]] });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Venue 1/ }));
    const detail = within(screen.getByRole('region', { name: 'Venue details' }));
    expect(detail.getByText('Tashi Dema (tashi@example.bt)')).toBeInTheDocument();
    expect(detail.getByText('Missing: Owner ID.')).toBeInTheDocument();
    fireEvent.click(detail.getByRole('button', { name: 'View Business license' }));
    expect(await detail.findByText('Document storage is not configured')).toBeInTheDocument();
  });

  it('approves a venue and refreshes the queue', async () => {
    const calls = stub({ PENDING: [[venue(1, 'PENDING')]] });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Venue 1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText(/Venue 1 approved/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PATCH' && c.path.endsWith(`${venue(1, 'PENDING').id}/approve`))).toBe(true);
    expect(calls.filter((c) => c.path === '/api/v1/admin/venues').length).toBeGreaterThanOrEqual(2);
  });

  it('rejects only with a reason the owner can read', async () => {
    const calls = stub({ PENDING: [[venue(1, 'PENDING')]] });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Venue 1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Reject…' }));
    const form = within(screen.getByRole('form', { name: 'Reject venue' }));
    fireEvent.click(form.getByRole('button', { name: 'Reject venue' }));
    expect(await screen.findByText(/at least 5 characters/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);

    fireEvent.change(form.getByLabelText('Reason (sent to the owner)'), { target: { value: 'The license photo is blurry' } });
    fireEvent.click(form.getByRole('button', { name: 'Reject venue' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ reason: 'The license photo is blurry' }));
  });

  it('offers suspend for live venues and reinstate for suspended ones, and pages with Load more', async () => {
    const calls = stub({
      APPROVED: [[venue(2, 'APPROVED')], [venue(3, 'APPROVED')]],
      SUSPENDED: [[venue(4, 'SUSPENDED', { rejectionReason: 'Unpaid subscription' })]],
    });
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Live' }));
    fireEvent.click(await screen.findByRole('button', { name: /Venue 2/ }));
    expect(screen.getByRole('button', { name: 'Suspend…' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByRole('button', { name: /Venue 3/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Suspended' }));
    fireEvent.click(await screen.findByRole('button', { name: /Venue 4/ }));
    expect(screen.getByText('Unpaid subscription')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reinstate' }));
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/reinstate'))).toBe(true));
  });
});
