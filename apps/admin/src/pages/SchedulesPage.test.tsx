import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Movie, OwnVenue, Resource, Schedule } from '@druk/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SchedulesPage } from './SchedulesPage';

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
const HALL: Resource = {
  id: '01936b2c-0000-7000-8000-0000000000b1',
  venueId: VENUE_ID,
  name: 'Hall 1',
  seatLayout: {
    rows: [
      { label: 'A', seats: 10, seatType: 'STANDARD' },
      { label: 'B', seats: 8, seatType: 'VIP' },
    ],
  },
  seatCount: 18,
  createdAt: '2026-12-01T00:00:00.000Z',
};
const SHOW: Schedule = {
  id: '01936b2c-0000-7000-8000-0000000000c1',
  venueId: VENUE_ID,
  resourceId: HALL.id,
  resourceName: 'Hall 1',
  movieId: null,
  title: 'Chang Khorlo',
  description: null,
  posterUrl: null,
  startTime: '2027-01-10T12:30:00.000Z',
  endTime: '2027-01-10T15:00:00.000Z',
  price: 30_000,
  currency: 'BTN',
  status: 'UPCOMING',
  totalCapacity: 18,
  availableCount: 15,
};

const seatId = (n: number) => `01936b2c-0000-7000-8000-${String(n).padStart(12, '0')}`;
const SEATS = [
  ...['A1', 'A2', 'A3'].map((identifier, i) => ({ id: seatId(i + 1), identifier, seatType: 'STANDARD' as const, price: 30_000, state: 'AVAILABLE' as const, blocked: false })),
  { id: seatId(4), identifier: 'B1', seatType: 'VIP' as const, price: 30_000, state: 'BOOKED' as const, blocked: true },
  { id: seatId(5), identifier: 'B2', seatType: 'VIP' as const, price: 30_000, state: 'BOOKED' as const, blocked: false },
];

type Call = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown> | null };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(venue: OwnVenue = VENUE, resources: Resource[] = [HALL], movies: Movie[] = []): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      const url = new URL(req.url);
      const text = await req.text();
      const call = { method: req.method, path: url.pathname, query: url.searchParams, body: text ? JSON.parse(text) : null };
      calls.push(call);
      const base = `/api/v1/venues/${VENUE_ID}`;
      if (call.path === '/api/v1/venues/mine') return json(venue);
      if (call.path === `${base}/movies`) return json({ items: movies });
      if (call.path === `${base}/resources` && call.method === 'GET') return json({ items: resources });
      if (call.path === `${base}/resources` && call.method === 'POST') return json({ ...HALL, id: '01936b2c-0000-7000-8000-0000000000b2', name: call.body!.name }, 201);
      if (call.path === `${base}/schedules` && call.method === 'GET') return json({ items: [SHOW], nextCursor: null });
      if (call.path === `${base}/schedules` && call.method === 'POST') return json({ ...SHOW, ...call.body, id: '01936b2c-0000-7000-8000-0000000000c2' }, 201);
      if (call.path === `${base}/schedules/slots`) return json({ created: 32 }, 201);
      if (call.path === `/api/v1/schedules/${SHOW.id}`) return json({ ...SHOW, seats: SEATS });
      if (call.path === `${base}/schedules/${SHOW.id}/seats`) return json({ changed: 2, skipped: ['A3'] });
      if (call.path === `${base}/schedules/${SHOW.id}/cancel`) return json({ ...SHOW, status: 'CANCELLED' });
      return json({ statusCode: 404, message: 'not stubbed', errorCode: 'NOT_FOUND', requestId: 'r' }, 404);
    }),
  );
  return calls;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SchedulesPage />
    </QueryClientProvider>,
  );
}

const pickDay = async (date: string) => fireEvent.change(await screen.findByLabelText('Day'), { target: { value: date } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SchedulesPage', () => {
  it('lists a day in venue time and asks for exactly that day', async () => {
    const calls = stub();
    renderPage();
    await pickDay('2027-01-10');
    const row = (await screen.findByText('Chang Khorlo')).closest('tr')!;
    expect(within(row).getByText('18:30–21:00')).toBeInTheDocument();
    expect(within(row).getByText('Nu 300')).toBeInTheDocument();
    expect(within(row).getByText('3 / 18')).toBeInTheDocument();
    const list = calls.filter((c) => c.method === 'GET' && c.path.endsWith('/schedules')).at(-1)!;
    expect(list.query.get('from')).toBe('2027-01-09T18:00:00.000Z');
    expect(list.query.get('to')).toBe('2027-01-10T18:00:00.000Z');
  });

  it('adds a late showtime that ends after midnight, with prices in chhertum', async () => {
    const calls = stub();
    renderPage();
    await pickDay('2027-01-10');
    const form = within(await screen.findByRole('region', { name: 'Add a showtime' }));
    fireEvent.change(form.getByLabelText('Title'), { target: { value: 'Late show' } });
    fireEvent.change(form.getByLabelText('Starts'), { target: { value: '22:30' } });
    fireEvent.change(form.getByLabelText(/^Ends/), { target: { value: '01:00' } });
    expect(form.getByText('next day')).toBeInTheDocument();
    fireEvent.change(form.getByLabelText('Standard seat price (Nu)'), { target: { value: '300' } });
    fireEvent.change(form.getByLabelText(/Vip seat price/), { target: { value: '450.50' } });
    fireEvent.click(form.getByRole('button', { name: 'Add showtime' }));
    await screen.findByText(/Late show added/);
    expect(calls.find((c) => c.method === 'POST' && c.path.endsWith('/schedules'))!.body).toEqual({
      resourceId: HALL.id,
      title: 'Late show',
      startTime: '2027-01-10T16:30:00.000Z',
      endTime: '2027-01-10T19:00:00.000Z',
      price: 30_000,
      seatTypePrices: { VIP: 45_050 },
    });
  });

  it('picks a saved film: no title needed and the end time follows its runtime', async () => {
    const film: Movie = {
      id: '01936b2c-0000-7000-8000-0000000000d1',
      venueId: VENUE_ID,
      title: 'Chang Khorlo',
      synopsis: null,
      posterUrl: null,
      runtimeMinutes: 135,
      rating: 'PG',
      language: null,
      archivedAt: null,
      upcomingShows: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const calls = stub(VENUE, [HALL], [film]);
    renderPage();
    await pickDay('2027-01-10');
    const form = await screen.findByRole('region', { name: 'Add a showtime' });
    fireEvent.change(await within(form).findByLabelText('Film'), { target: { value: film.id } });
    expect(within(form).queryByLabelText('Title')).toBeNull();
    fireEvent.change(within(form).getByLabelText('Starts'), { target: { value: '19:00' } });
    expect((within(form).getByLabelText(/^Ends/) as HTMLInputElement).value).toBe('21:15');
    fireEvent.change(within(form).getByLabelText('Standard seat price (Nu)'), { target: { value: '300' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add showtime' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/schedules'))).toBe(true));
    const body = calls.find((c) => c.method === 'POST' && c.path.endsWith('/schedules'))!.body!;
    expect(body).toMatchObject({ movieId: film.id, startTime: '2027-01-10T13:00:00.000Z', endTime: '2027-01-10T15:15:00.000Z' });
    expect(body).not.toHaveProperty('title');
  });

  it('adds a seated hall with lettered rows', async () => {
    const calls = stub();
    renderPage();
    const form = within(await screen.findByRole('form', { name: 'Add a hall or court' }));
    fireEvent.change(form.getByLabelText('Name'), { target: { value: 'Hall 2' } });
    fireEvent.click(form.getByRole('button', { name: '+ Add a row' }));
    fireEvent.change(form.getByLabelText('Row B type'), { target: { value: 'VIP' } });
    fireEvent.click(form.getByRole('button', { name: 'Add' }));
    await screen.findByText('Hall 2 added');
    expect(calls.find((c) => c.method === 'POST' && c.path.endsWith('/resources'))!.body).toEqual({
      name: 'Hall 2',
      seatLayout: {
        rows: [
          { label: 'A', seats: 10, seatType: 'STANDARD' },
          { label: 'B', seats: 10, seatType: 'VIP' },
        ],
      },
    });
  });

  it('cancels a showtime only after confirmation', async () => {
    const calls = stub();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderPage();
    await pickDay('2027-01-10');
    const row = (await screen.findByText('Chang Khorlo')).closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Cancel' }));
    expect(calls.some((c) => c.path.endsWith('/cancel'))).toBe(false);
    fireEvent.click(within(row).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(calls.some((c) => c.path.endsWith(`/schedules/${SHOW.id}/cancel`))).toBe(true));
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('blocks a whole row and reports seats left as is', async () => {
    const calls = stub();
    renderPage();
    await pickDay('2027-01-10');
    const row = (await screen.findByText('Chang Khorlo')).closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Seats' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Select row A' }));
    expect(screen.getByRole('button', { name: 'A2, For sale' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'B2, Sold' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'Block 3 selected' }));
    await screen.findByText(/2 seats blocked; A3 left as is/);
    const patch = calls.find((c) => c.method === 'PATCH')!;
    expect(patch.body).toEqual({ seatIds: [seatId(1), seatId(2), seatId(3)], blocked: true });
  });

  it('puts a blocked seat back on sale', async () => {
    const calls = stub();
    renderPage();
    await pickDay('2027-01-10');
    fireEvent.click(within((await screen.findByText('Chang Khorlo')).closest('tr')!).getByRole('button', { name: 'Seats' }));
    fireEvent.click(await screen.findByRole('button', { name: 'B1, Blocked' }));
    fireEvent.click(screen.getByRole('button', { name: 'Put back on sale' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ seatIds: [seatId(4)], blocked: false }));
  });

  it('generates court slots for a date range', async () => {
    const court: Resource = { ...HALL, id: '01936b2c-0000-7000-8000-0000000000b3', name: 'Court A', seatLayout: null, seatCount: 1 };
    const calls = stub(VENUE, [HALL, court]);
    renderPage();
    const form = within(await screen.findByRole('region', { name: 'Add court slots' }));
    expect(form.getByRole('option', { name: 'Court A' })).toBeInTheDocument();
    expect(form.queryByRole('option', { name: 'Hall 1' })).not.toBeInTheDocument();
    fireEvent.change(form.getByLabelText('First day'), { target: { value: '2027-01-10' } });
    fireEvent.change(form.getByLabelText('Last day'), { target: { value: '2027-01-11' } });
    fireEvent.change(form.getByLabelText('Price per slot (Nu)'), { target: { value: '800' } });
    fireEvent.click(form.getByRole('button', { name: 'Add slots' }));
    await screen.findByText('32 slots added');
    expect(calls.find((c) => c.path.endsWith('/schedules/slots'))!.body).toEqual({
      resourceId: court.id,
      title: 'Futsal',
      fromDate: '2027-01-10',
      toDate: '2027-01-11',
      dailyStart: '06:00',
      dailyEnd: '22:00',
      slotMinutes: 60,
      price: 80_000,
    });
  });

  it('waits for approval before showing schedules', async () => {
    stub({ ...VENUE, status: 'PENDING' });
    renderPage();
    expect(await screen.findByText(/once your venue is approved/)).toBeInTheDocument();
  });
});
