import { z } from 'zod';

export const Role = { USER: 'USER', VENUE_ADMIN: 'VENUE_ADMIN', SUPER_ADMIN: 'SUPER_ADMIN' } as const;
export type Role = (typeof Role)[keyof typeof Role];
export const roleSchema = z.enum([Role.USER, Role.VENUE_ADMIN, Role.SUPER_ADMIN]);

/** Emails are compared and stored lowercased. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** 8-128 chars. The upper bound keeps hashing cost bounded; the API also rejects common passwords. */
export const passwordSchema = z.string().min(8, 'Password must be at least 8 characters').max(128);

/** E.164, e.g. +97517123456. */
export const phoneSchema = z.string().trim().regex(/^[+][1-9][0-9]{6,14}$/, 'Phone must be in international format, e.g. +97517123456');

/** Opaque single-use tokens (refresh, verify-email, reset-password): base64url, fixed length range. */
const opaqueTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/, 'Invalid token');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: emailSchema,
  phone: phoneSchema.optional(),
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({ refreshToken: opaqueTokenSchema });
export type RefreshInput = z.infer<typeof refreshSchema>;

export const emailOnlySchema = z.object({ email: emailSchema });
export type EmailOnlyInput = z.infer<typeof emailOnlySchema>;

export const verifyEmailSchema = z.object({ token: opaqueTokenSchema });
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const resetPasswordSchema = z.object({ token: opaqueTokenSchema, password: passwordSchema });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** The only user shape the API ever returns: no password hash, no internal fields. */
export const publicUserSchema = z.object({
  id: z.uuid(),
  fullName: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  role: roleSchema,
  isVerified: z.boolean(),
  avatarUrl: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

export const authTokensSchema = z.object({
  accessToken: z.string(),
  /** Seconds until the access token expires. */
  expiresIn: z.number().int().positive(),
  refreshToken: z.string(),
  user: publicUserSchema,
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

/** Generic reply for register / forgot-password / resend-verification: identical whether or not the account exists. */
export const acceptedResponseSchema = z.object({ message: z.string() });
export type AcceptedResponse = z.infer<typeof acceptedResponseSchema>;

/**
 * Admin web session (browser): tokens live in httpOnly cookies set by POST /auth/web/login, never in JS.
 * Every state-changing request made with the cookie must echo the CSRF cookie in the CSRF header (double submit).
 * The mobile app keeps Bearer tokens and never uses these.
 */
export const WEB_SESSION = {
  accessCookie: '__Host-druk_at',
  refreshCookie: '__Secure-druk_rt',
  /** Readable by the admin's JS (not httpOnly) so it can copy it into the header. */
  csrfCookie: '__Host-druk_csrf',
  csrfHeader: 'X-CSRF-Token',
  /** The refresh cookie is only sent to the web auth routes. */
  refreshCookiePath: '/api/v1/auth/web',
} as const;
