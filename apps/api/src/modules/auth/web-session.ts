import { randomBytes, timingSafeEqual } from 'node:crypto';
import { type AuthTokens, ErrorCode, WEB_SESSION } from '@druk/shared';
import type { CookieOptions, Request, Response } from 'express';
import { AppException } from '../../common/exceptions/app.exception';

/** Methods that change state: cookie-authenticated requests using them must pass the CSRF check. */
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Admin web session cookies. All Secure (localhost counts as secure in browsers) and SameSite=Strict.
 * __Host- cookies are host-only with Path=/, so no other site or subdomain can set or overwrite them.
 */
const base: CookieOptions = { secure: true, sameSite: 'strict' };

/** Reads one cookie from the raw header (no cookie-parser dependency). */
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function setSessionCookies(res: Response, tokens: AuthTokens, refreshTtlDays: number): void {
  const refreshMs = refreshTtlDays * 24 * 60 * 60 * 1000;
  res.cookie(WEB_SESSION.accessCookie, tokens.accessToken, { ...base, httpOnly: true, path: '/', maxAge: tokens.expiresIn * 1000 });
  res.cookie(WEB_SESSION.refreshCookie, tokens.refreshToken, {
    ...base,
    httpOnly: true,
    path: WEB_SESSION.refreshCookiePath,
    maxAge: refreshMs,
  });
  // A fresh CSRF token per session/rotation; JS-readable on purpose (double submit).
  res.cookie(WEB_SESSION.csrfCookie, randomBytes(32).toString('base64url'), { ...base, httpOnly: false, path: '/', maxAge: refreshMs });
}

export function clearSessionCookies(res: Response): void {
  res.clearCookie(WEB_SESSION.accessCookie, { ...base, httpOnly: true, path: '/' });
  res.clearCookie(WEB_SESSION.refreshCookie, { ...base, httpOnly: true, path: WEB_SESSION.refreshCookiePath });
  res.clearCookie(WEB_SESSION.csrfCookie, { ...base, httpOnly: false, path: '/' });
}

/** Double submit: the header must equal the CSRF cookie (constant-time). Only for unsafe methods. */
export function assertCsrf(req: Request): void {
  if (!UNSAFE_METHODS.has(req.method)) return;
  const cookie = readCookie(req, WEB_SESSION.csrfCookie);
  const header = req.headers[WEB_SESSION.csrfHeader.toLowerCase()];
  const ok =
    typeof cookie === 'string' &&
    typeof header === 'string' &&
    cookie.length > 0 &&
    cookie.length === header.length &&
    timingSafeEqual(Buffer.from(cookie), Buffer.from(header));
  if (!ok) throw new AppException(403, ErrorCode.CSRF_INVALID, 'Missing or invalid CSRF token');
}
