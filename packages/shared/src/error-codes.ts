/**
 * Machine-readable error codes returned in every API error body as `errorCode`.
 * Clients switch on these, never on `message` (which may be translated or reworded).
 * Add new codes here only; the API, mobile and admin all import from this file.
 */
export const ErrorCode = {
  // Generic (HTTP-level)
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  BAD_REQUEST: 'BAD_REQUEST',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  // Auth
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  INVALID_TOKEN: 'INVALID_TOKEN',
  WEAK_PASSWORD: 'WEAK_PASSWORD',
  CSRF_INVALID: 'CSRF_INVALID',
  // Users
  PHONE_IN_USE: 'PHONE_IN_USE',
  VENUE_ADMIN_HAS_VENUE: 'VENUE_ADMIN_HAS_VENUE',
  // Venues
  VENUE_NOT_FOUND: 'VENUE_NOT_FOUND',
  VENUE_ALREADY_REGISTERED: 'VENUE_ALREADY_REGISTERED',
  VENUE_INVALID_STATE: 'VENUE_INVALID_STATE',
  VENUE_DOCUMENTS_MISSING: 'VENUE_DOCUMENTS_MISSING',
  DOCUMENT_NOT_FOUND: 'DOCUMENT_NOT_FOUND',
  DOCUMENT_INVALID: 'DOCUMENT_INVALID',
  DOCUMENT_LIMIT_REACHED: 'DOCUMENT_LIMIT_REACHED',
  STORAGE_UNAVAILABLE: 'STORAGE_UNAVAILABLE',
  // Booking
  SEAT_LOCKED: 'SEAT_LOCKED',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Default errorCode for a bare HTTP status when the thrower did not pick a specific code. */
export function errorCodeForStatus(status: number): ErrorCode {
  switch (status) {
    case 400:
      return ErrorCode.BAD_REQUEST;
    case 401:
      return ErrorCode.UNAUTHENTICATED;
    case 403:
      return ErrorCode.FORBIDDEN;
    case 404:
      return ErrorCode.NOT_FOUND;
    case 409:
      return ErrorCode.CONFLICT;
    case 429:
      return ErrorCode.RATE_LIMITED;
    default:
      return status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.BAD_REQUEST;
  }
}
