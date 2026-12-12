import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { OwnVenue } from '@druk/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VenueProfilePage } from './VenueProfilePage';

const VENUE: OwnVenue = {
  id: '01936b2c-0000-7000-8000-0000000000aa',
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
  refundPolicy: [
    { hoursBefore: 24, percent: 100 },
    { hoursBefore: 2, percent: 50 },
  ],
  status: 'APPROVED',
  submittedAt: null,
  rejectionReason: null,
  approvedAt: null,
  commissionRateBps: 800,
  documents: [],
  createdAt: new Date().toISOString(),
};

type Call = { method: string; path: string; body: unknown };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(venue: OwnVenue | null): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      const text = await req.text();
      const call = { method: req.method, path: new URL(req.url).pathname, body: text ? JSON.parse(text) : null };
      calls.push(call);
      if (call.path === '/api/v1/venues/mine') {
        return venue ? json(venue) : json({ statusCode: 404, message: 'Venue not found', errorCode: 'VENUE_NOT_FOUND', requestId: 'r' }, 404);
      }
      if (call.method === 'PATCH') return json({ ...venue, ...(call.body as object) });
      return json({}, 404);
    }),
  );
  return calls;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <VenueProfilePage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('VenueProfilePage', () => {
  it('shows the venue with its commission and current refund policy', async () => {
    stub(VENUE);
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Lugar Cinema' })).toBeInTheDocument();
    expect(screen.getByText('8% per booking')).toBeInTheDocument();
    expect(screen.getByText('Cancel 24 h or more before the start: 100% back')).toBeInTheDocument();
    expect(screen.getByText('Later than 2 h before the start: no refund')).toBeInTheDocument();
  });

  it('saves only the contact fields that changed', async () => {
    const calls = stub(VENUE);
    renderPage();
    const form = await screen.findByRole('form', { name: 'Contact details' });
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '+97517111111' } });
    fireEvent.click(form.querySelector('button[type=submit]')!);
    await screen.findByText('Saved');
    const patch = calls.find((c) => c.method === 'PATCH');
    expect(patch).toMatchObject({ path: `/api/v1/venues/${VENUE.id}`, body: { phone: '+97517111111' } });
  });

  it('refuses rules out of order and saves a valid policy', async () => {
    const calls = stub(VENUE);
    renderPage();
    const form = await screen.findByRole('form', { name: 'Refund policy' });
    const save = form.querySelector('button[type=submit]') as HTMLButtonElement;

    fireEvent.change(screen.getByLabelText('Rule 2 hours'), { target: { value: '48' } });
    expect(await screen.findByText(/from the most hours before the start to the fewest/)).toBeInTheDocument();
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Rule 2 hours'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Rule 2 percent'), { target: { value: '25' } });
    expect(screen.getByText('Cancel 6 h or more before the start: 25% back')).toBeInTheDocument();
    fireEvent.click(save);
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({
      refundPolicy: [
        { hoursBefore: 24, percent: 100 },
        { hoursBefore: 6, percent: 25 },
      ],
    });
  });

  it('explains when there is no venue, and offers no editing when suspended', async () => {
    stub(null);
    renderPage();
    expect(await screen.findByText('This account has no venue yet.')).toBeInTheDocument();
    cleanup();

    stub({ ...VENUE, status: 'SUSPENDED' });
    renderPage();
    expect(await screen.findByText(/suspended, so its details cannot be changed/)).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Contact details' })).not.toBeInTheDocument();
  });
});
