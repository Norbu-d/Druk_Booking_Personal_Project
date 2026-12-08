import type { Role } from '@druk/shared';

/** The authenticated principal, taken only from a verified access token (never from request input). */
export interface AuthUser {
  userId: string;
  role: Role;
  /** Set for VENUE_ADMIN: the one venue they manage. */
  venueId: string | null;
}

declare module 'express' {
  interface Request {
    user?: AuthUser;
  }
}
