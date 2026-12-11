/**
 * Typed API client for mobile and admin: import from '@druk/shared/api' (kept out of the main entry so the API
 * server never loads it). Paths, params, bodies and responses come from schema.ts, generated from the API's
 * OpenAPI document: after changing an endpoint run `pnpm api:generate` at the repo root.
 *
 *   const api = createApiClient({ baseUrl: 'https://api.example', getAccessToken: () => store.accessToken });
 *   const { data, error } = await api.GET('/api/v1/venues', { params: { query: { city: 'Thimphu' } } });
 *   // error is the shared ErrorResponse: switch on error.errorCode, never on the message.
 */
import createClient, { type Client, type Middleware } from 'openapi-fetch';
import type { components, paths } from './schema';

export type { components, paths };
export type ApiSchemas = components['schemas'];

export interface ApiClientOptions {
  /** Origin only, e.g. https://drukapi.example (paths already start with /api/v1). */
  baseUrl: string;
  /** Called before each request; return null when signed out. The app owns refresh (serialize refresh calls). */
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
  /** Custom fetch (tests, or a platform fetch). */
  fetch?: typeof globalThis.fetch;
}

export function createApiClient(options: ApiClientOptions): Client<paths> {
  const client = createClient<paths>({ baseUrl: options.baseUrl, fetch: options.fetch });
  const getToken = options.getAccessToken;
  if (getToken) {
    const auth: Middleware = {
      async onRequest({ request }) {
        const token = await getToken();
        if (token) request.headers.set('Authorization', `Bearer ${token}`);
        return request;
      },
    };
    client.use(auth);
  }
  return client;
}

export type ApiClient = ReturnType<typeof createApiClient>;
