import { listUpcomingSchedules, listVenues } from './venues';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => jest.restoreAllMocks());

describe('listVenues', () => {
  it('asks for one type and the next page', async () => {
    const urls: URL[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      urls.push(new URL((input as Request).url));
      return json({ items: [], nextCursor: null });
    });
    await listVenues('FUTSAL', '01936b2c-0000-7000-8000-000000000009');
    expect(urls[0]!.pathname).toBe('/api/v1/venues');
    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({ limit: '20', type: 'FUTSAL', cursor: '01936b2c-0000-7000-8000-000000000009' });
    await listVenues(undefined);
    expect(urls[1]!.searchParams.has('type')).toBe(false);
  });

  it('fails with NETWORK when offline', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    await expect(listVenues(undefined)).rejects.toMatchObject({ errorCode: 'NETWORK' });
  });
});

describe('listUpcomingSchedules', () => {
  const show = (n: number, status = 'UPCOMING') => ({ id: `01936b2c-0000-7000-8000-00000000000${n}`, status });

  it('follows the cursor and keeps only bookable schedules', async () => {
    const cursors: (string | null)[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL((input as Request).url);
      cursors.push(url.searchParams.get('cursor'));
      expect(url.searchParams.get('from')).toBe('2027-01-09T18:00:00.000Z');
      return url.searchParams.get('cursor')
        ? json({ items: [show(3), show(4, 'CANCELLED')], nextCursor: null })
        : json({ items: [show(1), show(2, 'COMPLETED')], nextCursor: show(2).id });
    });
    const venueId = '01936b2c-0000-7000-8000-0000000000aa';
    const items = await listUpcomingSchedules(venueId, '2027-01-09T18:00:00.000Z', '2027-01-16T18:00:00.000Z');
    expect(items.map((s) => s.id)).toEqual([show(1).id, show(3).id]);
    expect(cursors).toEqual([null, show(2).id]);
  });
});
