import { createApiClient } from './index';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('createApiClient', () => {
  it('builds typed URLs with query params and adds the bearer token', async () => {
    const fetchMock = jest.fn(async (_req: Request) => json({ items: [], nextCursor: null }));
    const api = createApiClient({ baseUrl: 'https://api.test', getAccessToken: () => 'tok', fetch: fetchMock as never });

    const { data, error } = await api.GET('/api/v1/venues', { params: { query: { city: 'Thimphu', limit: 5 } } });
    expect(error).toBeUndefined();
    expect(data?.items).toEqual([]);

    const req = fetchMock.mock.calls[0]![0];
    expect(req.url).toBe('https://api.test/api/v1/venues?city=Thimphu&limit=5');
    expect(req.headers.get('Authorization')).toBe('Bearer tok');
  });

  it('returns the shared error body on failure and sends no token when signed out', async () => {
    const body = { statusCode: 404, message: 'Venue not found', errorCode: 'VENUE_NOT_FOUND', requestId: 'r1' };
    const fetchMock = jest.fn(async (_req: Request) => json(body, 404));
    const api = createApiClient({ baseUrl: 'https://api.test', getAccessToken: () => null, fetch: fetchMock as never });

    const { data, error } = await api.GET('/api/v1/venues/{id}', { params: { path: { id: '019ae2b4-7c1a-7000-8000-000000000001' } } });
    expect(data).toBeUndefined();
    expect(error?.errorCode).toBe('VENUE_NOT_FOUND');
    expect(fetchMock.mock.calls[0]![0].headers.get('Authorization')).toBeNull();
  });

  it('typed request bodies (compile-time check)', async () => {
    const fetchMock = jest.fn(async (_req: Request) => json({ message: 'ok' }, 202));
    const api = createApiClient({ baseUrl: 'https://api.test', fetch: fetchMock as never });
    const { data } = await api.POST('/api/v1/auth/forgot-password', { body: { email: 'a@b.bt' } });
    expect(data?.message).toBe('ok');
  });
});
