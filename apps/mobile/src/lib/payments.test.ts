import { getPaymentMethods, initiatePayment } from './payments';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
afterEach(() => jest.restoreAllMocks());

describe('payments', () => {
  it('offers only in-app methods', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(json({ methods: ['MOCK', 'CASH', 'STRIPE'] }));
    await expect(getPaymentMethods()).resolves.toEqual(['MOCK', 'STRIPE']);
  });

  it('sends the idempotency key and surfaces provider outages by code', async () => {
    const seen: Request[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      seen.push(input as Request);
      return json({ statusCode: 503, errorCode: 'PAYMENT_PROVIDER_UNAVAILABLE', message: 'x', requestId: 'r' }, 503);
    });
    await expect(initiatePayment('01936b2c-0000-7000-8000-0000000000b1', 'STRIPE', 'key-12345678')).rejects.toMatchObject({ errorCode: 'PAYMENT_PROVIDER_UNAVAILABLE' });
    expect(seen[0]!.headers.get('Idempotency-Key')).toBe('key-12345678');
    expect(await seen[0]!.json()).toEqual({ bookingId: '01936b2c-0000-7000-8000-0000000000b1', method: 'STRIPE' });
  });
});
