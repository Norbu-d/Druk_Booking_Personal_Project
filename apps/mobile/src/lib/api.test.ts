import { fetchHealth } from './api';

const okBody = { status: 'ok', uptimeSeconds: 3, timestamp: new Date().toISOString() };

describe('fetchHealth', () => {
  afterEach(() => jest.restoreAllMocks());

  it('returns the parsed health body', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => okBody } as Response);
    await expect(fetchHealth()).resolves.toEqual(okBody);
  });

  it('rejects a body that does not match the shared schema', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: 'down' }) } as Response);
    await expect(fetchHealth()).rejects.toThrow();
  });

  it('rejects non-2xx responses', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 503, json: async () => ({}) } as Response);
    await expect(fetchHealth()).rejects.toThrow('503');
  });
});
