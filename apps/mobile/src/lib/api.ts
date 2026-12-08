import { type HealthResponse, healthResponseSchema } from '@druk/shared';

/**
 * API origin, baked in at build time (eas.json env or .env as EXPO_PUBLIC_API_URL).
 * Android emulators reach the host machine at 10.0.2.2, not localhost.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:3000').replace(/\/+$/, '');

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/api/v1/health`, { signal });
  if (!res.ok) throw new Error(`API responded ${res.status}`);
  // Validate against the shared schema: the app never trusts the wire shape blindly.
  return healthResponseSchema.parse(await res.json());
}
