import { holdSeats, listMyBookings, newIdempotencyKey } from './bookings';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => jest.restoreAllMocks());

describe('booking calls', () => {
  it('makes distinct idempotency keys the API accepts (8-128 chars)', () => {
    const keys = new Set(Array.from({ length: 50 }, newIdempotencyKey));
    expect(keys.size).toBe(50);
    for (const k of keys) expect(k.length).toBeGreaterThanOrEqual(8);
  });

  it('holds seats with the key header and reports SEAT_LOCKED', async () => {
    const seen: Request[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      seen.push(input as Request);
      return json({ statusCode: 409, errorCode: 'SEAT_LOCKED', message: 'x', requestId: 'r' }, 409);
    });
    await expect(holdSeats('01936b2c-0000-7000-8000-0000000000c1', ['01936b2c-0000-7000-8000-0000000000d1'], 'key-abcdefgh')).rejects.toMatchObject({ errorCode: 'SEAT_LOCKED' });
    expect(seen[0]!.headers.get('Idempotency-Key')).toBe('key-abcdefgh');
  });

  it('lists my bookings by status', async () => {
    let url: URL | undefined;
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      url = new URL((input as Request).url);
      return json({ items: [], nextCursor: null });
    });
    await listMyBookings('CONFIRMED');
    expect(url!.pathname).toBe('/api/v1/users/me/bookings');
    expect(url!.searchParams.get('status')).toBe('CONFIRMED');
  });
});
