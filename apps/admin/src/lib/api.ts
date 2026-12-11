import { errorResponseSchema, type HealthResponse, healthResponseSchema } from '@druk/shared';

/**
 * Every call is same-origin under /api/v1: Vercel rewrites /api/* to the API in production and the Vite dev
 * server proxies it locally. Same-origin keeps the session cookies first-party and needs no CORS.
 */
const API_BASE = '/api/v1';

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/health`, { signal });
  if (!res.ok) throw new Error(`API responded ${res.status}`);
  // Validate the response against the shared schema: the admin never trusts the wire shape blindly.
  return healthResponseSchema.parse(await res.json());
}

/** An API error with the server's message and code, safe to show to the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly errorCode: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Turns an error body (anything) into an ApiError; unknown shapes get a generic message. */
export function toApiError(body: unknown, status: number): ApiError {
  const parsed = errorResponseSchema.safeParse(body);
  if (parsed.success) {
    const detail = parsed.data.details?.[0]?.message;
    return new ApiError(detail ?? parsed.data.message, parsed.data.errorCode, status);
  }
  return new ApiError('Something went wrong. Please try again.', 'INTERNAL', status);
}

async function postJson(path: string, body: unknown): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok) return;
  throw toApiError(await res.json().catch(() => null), res.status);
}

export const verifyEmail = (token: string) => postJson('/auth/verify-email', { token });
export const resetPassword = (token: string, password: string) => postJson('/auth/reset-password', { token, password });
