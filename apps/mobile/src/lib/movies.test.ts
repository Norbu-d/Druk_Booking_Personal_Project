import type { Schedule } from '@druk/shared';
import { getMovie, listNowShowing, showsByDay } from './movies';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => jest.restoreAllMocks());

describe('movies api', () => {
  it('asks for now showing and one film', async () => {
    const urls: URL[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      urls.push(new URL((input as Request).url));
      return urls.length === 1 ? json({ items: [] }) : json({ id: 'x', schedules: [] });
    });
    expect(await listNowShowing()).toEqual([]);
    expect(urls[0]!.pathname).toBe('/api/v1/movies');
    await getMovie('01936b2c-0000-7000-8000-0000000000d1');
    expect(urls[1]!.pathname).toBe('/api/v1/movies/01936b2c-0000-7000-8000-0000000000d1');
  });

  it('surfaces a missing film as its API error', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(json({ statusCode: 404, message: 'Movie not found', errorCode: 'MOVIE_NOT_FOUND', requestId: 'r' }, 404));
    await expect(getMovie('01936b2c-0000-7000-8000-0000000000d1')).rejects.toMatchObject({ errorCode: 'MOVIE_NOT_FOUND' });
  });
});

describe('showsByDay', () => {
  const show = (id: string, startTime: string) => ({ id, startTime }) as Schedule;

  it('groups by venue-local date in start order and drops started shows', () => {
    // Asia/Thimphu is UTC+6: 19:00Z on the 10th is 01:00 on the 11th.
    const days = showsByDay(
      [show('late', '2027-01-10T19:00:00.000Z'), show('past', '2027-01-09T12:00:00.000Z'), show('eve', '2027-01-10T12:30:00.000Z'), show('next', '2027-01-11T08:00:00.000Z')],
      'Asia/Thimphu',
      Date.parse('2027-01-10T00:00:00.000Z'),
    );
    expect(days.map((d) => [d.date, d.shows.map((s) => s.id)])).toEqual([
      ['2027-01-10', ['eve']],
      ['2027-01-11', ['late', 'next']],
    ]);
  });
});
