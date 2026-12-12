import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Movie, OwnVenue } from '@druk/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoviesPage } from './MoviesPage';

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
const FILM: Movie = {
  id: '01936b2c-0000-7000-8000-0000000000d1',
  venueId: VENUE_ID,
  title: 'Chang Khorlo',
  synopsis: 'A wheel of fate.',
  posterUrl: 'https://img.example/chang.jpg',
  runtimeMinutes: 135,
  rating: 'PG',
  language: 'Dzongkha',
  archivedAt: null,
  upcomingShows: 3,
  createdAt: '2026-12-01T00:00:00.000Z',
};
const OLD: Movie = { ...FILM, id: '01936b2c-0000-7000-8000-0000000000d2', title: 'Old Film', archivedAt: '2026-12-05T00:00:00.000Z', upcomingShows: 0 };

type Call = { method: string; path: string; body: Record<string, unknown> | null };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function stub(): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      const text = await req.text();
      const call = { method: req.method, path: new URL(req.url).pathname, body: text ? JSON.parse(text) : null };
      calls.push(call);
      const base = `/api/v1/venues/${VENUE_ID}/movies`;
      if (call.path === '/api/v1/venues/mine') return json(VENUE);
      if (call.path === base && call.method === 'GET') return json({ items: [FILM, OLD] });
      if (call.path === base && call.method === 'POST') return json({ ...FILM, ...call.body, id: '01936b2c-0000-7000-8000-0000000000d3', upcomingShows: 0 }, 201);
      if (call.path === `${base}/${FILM.id}` && call.method === 'PATCH') return json({ ...FILM, ...call.body });
      if (call.path === `${base}/${FILM.id}/archive`) return json({ ...FILM, archivedAt: '2026-12-13T00:00:00.000Z' });
      return json({ statusCode: 404, message: 'not stubbed', errorCode: 'NOT_FOUND', requestId: 'r' }, 404);
    }),
  );
  return calls;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MoviesPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('MoviesPage', () => {
  it('lists active films with runtime and shows, archived ones folded away', async () => {
    stub();
    renderPage();
    const row = (await screen.findByText('Chang Khorlo')).closest('li')!;
    expect(within(row).getByText('2 h 15 min · PG · Dzongkha')).toBeTruthy();
    expect(within(row).getByText('3 upcoming showtimes')).toBeTruthy();
    expect(within(row).getByAltText('Poster of Chang Khorlo')).toBeTruthy();
    expect(screen.getByText('Archived (1)')).toBeTruthy();
  });

  it('adds a film, sending only filled fields', async () => {
    const calls = stub();
    renderPage();
    const form = within(await screen.findByRole('region', { name: 'Add a film' }));
    fireEvent.change(form.getByLabelText('Title'), { target: { value: 'Archers of Paro' } });
    fireEvent.change(form.getByLabelText('Runtime (minutes)'), { target: { value: '125' } });
    fireEvent.change(form.getByLabelText('Rating'), { target: { value: 'U' } });
    fireEvent.click(form.getByRole('button', { name: 'Add film' }));
    await screen.findByText('Archers of Paro added');
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ title: 'Archers of Paro', runtimeMinutes: 125, rating: 'U' });
  });

  it('refuses a poster link that is not https', async () => {
    const calls = stub();
    renderPage();
    const form = within(await screen.findByRole('region', { name: 'Add a film' }));
    fireEvent.change(form.getByLabelText('Title'), { target: { value: 'X' } });
    fireEvent.change(form.getByLabelText('Runtime (minutes)'), { target: { value: '90' } });
    fireEvent.change(form.getByLabelText('Poster link'), { target: { value: 'http://img.example/x.jpg' } });
    fireEvent.click(form.getByRole('button', { name: 'Add film' }));
    await screen.findByText('Use an https:// image link');
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('edits a film and clears emptied fields, then archives it', async () => {
    const calls = stub();
    renderPage();
    const row = (await screen.findByText('Chang Khorlo')).closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Edit' }));
    const form = within(await screen.findByRole('region', { name: 'Edit film' }));
    fireEvent.change(form.getByLabelText('Synopsis'), { target: { value: '' } });
    fireEvent.click(form.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(calls.find((c) => c.method === 'PATCH')!.body).toMatchObject({ title: 'Chang Khorlo', runtimeMinutes: 135, synopsis: null, rating: 'PG' });

    fireEvent.click(within((await screen.findByText('Chang Khorlo')).closest('li')!).getByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/archive'))).toBe(true));
  });
});
