import { errorResponseSchema, type HealthResponse, healthResponseSchema } from '@druk/shared';

/** API origin from the build env; local API by default. Every call goes through /api/v1. */
export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/api/v1/health`, { signal });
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

async function postJson(path: string, body: unknown): Promise<void> {
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok) return;
  const parsed = errorResponseSchema.safeParse(await res.json().catch(() => null));
  if (parsed.success) {
    const detail = parsed.data.details?.[0]?.message;
    throw new ApiError(detail ?? parsed.data.message, parsed.data.errorCode, res.status);
  }
  throw new ApiError('Something went wrong. Please try again.', 'INTERNAL', res.status);
}

export const verifyEmail = (token: string) => postJson('/auth/verify-email', { token });
export const resetPassword = (token: string, password: string) => postJson('/auth/reset-password', { token, password });
