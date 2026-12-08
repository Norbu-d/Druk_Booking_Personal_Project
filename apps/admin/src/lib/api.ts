import { type HealthResponse, healthResponseSchema } from '@druk/shared';

/** API origin from the build env; local API by default. Every call goes through /api/v1. */
export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/api/v1/health`, { signal });
  if (!res.ok) throw new Error(`API responded ${res.status}`);
  // Validate the response against the shared schema: the admin never trusts the wire shape blindly.
  return healthResponseSchema.parse(await res.json());
}
