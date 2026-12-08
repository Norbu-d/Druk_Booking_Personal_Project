# Security plan (standard: OWASP ASVS Level 2)

## Authentication and sessions
- Passwords: argon2id (bcrypt cost 12 acceptable fallback). Minimum 8 chars, reject common passwords.
- Access JWT 15 min; refresh 7 days, rotated on every use, stored hashed, reuse revokes the whole family.
- Mobile: tokens in Expo SecureStore (never AsyncStorage), Bearer header. Admin web: httpOnly + Secure + SameSite=Strict cookies + CSRF token.
- Login, register, forgot/reset password: strict rate limits per IP and per account; generic error messages (no user enumeration).

## Authorization
- JwtGuard + RolesGuard + VenueScopeGuard on every route; routes are private by default, public only with @Public().
- venueId/userId always from the JWT. Test: venue admin A requests venue B's bookings, revenue, schedules -> 403.
- Super-admin actions write to audit_logs.

## Input, output, transport
- Zod validation on every input; 400 on bad data. Prisma only; no raw SQL with user input.
- Responses use explicit DTO/select; never return password_hash or internal fields.
- HTTPS only with HSTS, Helmet headers, CORS whitelist (app + admin domain), no wildcard.
- Uploads: images only (jpg/png/webp), size cap, random file names, stored in S3, never served from the app server.

## Payments and tickets
- Webhook: verify signature, store in webhook_events (unique event id), ack duplicates silently, 10 s timeout on provider calls, circuit breaker.
- Never store card data. Idempotency-Key on payment initiate and booking confirm.
- QR: HMAC-signed token with key id, single use via atomic UPDATE, verified server-side. Plan Ed25519 if offline scanning is needed.

## Secrets and supply chain
- No secrets in code; .env locally, AWS Secrets Manager in production. gitleaks in CI.
- npm audit, Dependabot/Renovate, Semgrep + CodeQL, Trivy on Docker images. Versions pinned, no "latest".
- Docker runs as non-root.

## Logging
Structured JSON (pino), request ID on every line, never log tokens, passwords, full emails or webhook secrets. Minimal INFO in production.

## Before real money
Full ASVS L2 self-audit, then one paid external penetration test (Phase 8).
