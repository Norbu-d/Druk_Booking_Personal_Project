import { markRead, notificationTarget } from './notifications';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

afterEach(() => jest.restoreAllMocks());

describe('notifications', () => {
  it('maps deep-link data to app screens', () => {
    expect(notificationTarget({ screen: 'booking', bookingId: 'b1' })).toEqual({ pathname: '/booking/[id]', params: { id: 'b1' } });
    expect(notificationTarget({ screen: 'venue', venueId: 'v1' })).toEqual({ pathname: '/venue/[id]', params: { id: 'v1' } });
    expect(notificationTarget({ screen: 'booking' })).toBeNull();
    expect(notificationTarget({ screen: 'support', ticketId: 't1' })).toEqual({ pathname: '/support/[id]', params: { id: 't1' } });
    expect(notificationTarget(null)).toBeNull();
  });

  it('marks everything read with all: true', async () => {
    const seen: Request[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      seen.push(input as Request);
      return new Response(JSON.stringify({ updated: 3 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    await expect(markRead({ all: true })).resolves.toBe(3);
    expect(seen[0]!.method).toBe('PATCH');
    expect(await seen[0]!.json()).toEqual({ all: true });
  });
});
