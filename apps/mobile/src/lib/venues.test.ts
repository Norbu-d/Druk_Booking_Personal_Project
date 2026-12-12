import { listVenues } from './venues';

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
