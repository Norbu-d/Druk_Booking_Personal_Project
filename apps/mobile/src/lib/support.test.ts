import { createTicket, replyTicket } from './support';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => jest.restoreAllMocks());

describe('support calls', () => {
  it('opens a ticket about a booking', async () => {
    const seen: Request[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      seen.push(input as Request);
      return json({ id: 't1' }, 201);
    });
    await createTicket({ subject: 'Refund missing', body: 'My refund has not arrived.', bookingId: '01936b2c-0000-7000-8000-0000000000b1' });
    expect(new URL(seen[0]!.url).pathname).toBe('/api/v1/support-tickets');
    expect(await seen[0]!.json()).toMatchObject({ bookingId: '01936b2c-0000-7000-8000-0000000000b1' });
  });

  it('reports a closed ticket by code', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(json({ statusCode: 409, errorCode: 'SUPPORT_TICKET_CLOSED', message: 'x', requestId: 'r' }, 409));
    await expect(replyTicket('01936b2c-0000-7000-8000-0000000000a1', 'hello')).rejects.toMatchObject({ errorCode: 'SUPPORT_TICKET_CLOSED' });
  });
});
