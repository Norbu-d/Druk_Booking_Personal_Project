# Phase 2: Core backend
Status: IN PROGRESS
Goal: Auth with three roles, venue registration/approval, full Prisma schema, notification and email plumbing.

## Done
- apps/api/prisma/schema.prisma -> all data-model tables + venue_documents, one_time_tokens; UUIDv7, timestamptz, integer money
- apps/api/prisma/migrations/*_init -> first migration (applied locally and on Railway)
- apps/api/prisma/migrations/*_db_constraints -> partial uniques (live email/phone, one active booking per seat) and CHECKs
- railway.json + Railway service -> prisma migrate deploy runs before every deploy
- .gitattributes -> LF everywhere (Prisma migration checksums)
- packages/shared/src/auth.ts -> Zod auth schemas, Role, PublicUser, AuthTokens; new auth error codes
- apps/api/src/modules/auth/ -> register, login, refresh (rotation + family revoke on reuse), logout, verify-email, resend, forgot/reset; argon2id; per-account lockout in Redis; strict per-IP throttles
- apps/api/src/common/guards/ -> JwtAuthGuard (private by default), RolesGuard, VenueScopeGuard; decorators @Roles, @VenueScoped, @CurrentUser
- apps/api/src/modules/users/ -> GET /users/me (explicit select, no password hash)
- apps/api/src/modules/mail/ -> MailService: queues mail when RESEND_API_KEY set; test outbox; dev logs link; prod without key drops with a warning
- apps/api/test/integration/ -> Testcontainers Postgres + Redis; 9 auth flow tests; CI runs pnpm test:int
- Railway env: JWT_ACCESS_SECRET, APP_LINK_BASE_URL set
- Verified 2026-12-09: Railway deploy + CI green for auth commit; live auth smoke test OK
- apps/api/src/modules/users/ -> UsersService: PATCH /users/me (409 PHONE_IN_USE), DELETE /users/me (password re-entry, soft delete, sessions + push tokens removed, blocked while managing a venue), POST /users/me/push-token (upsert, moves between accounts)
- packages/shared/src/users.ts -> updateMe, deleteMe, pushToken schemas
- apps/api/test/integration/helpers.ts -> createTestApp, signUp; users.int.spec.ts (6 tests, 15 integration total)
- apps/api/src/jobs/ -> BullMQ (own Redis connection), mail queue (3 attempts, exponential backoff, failed jobs kept), MailProcessor -> Resend HTTP API with idempotency key; templates (text + escaped HTML); not registered under test
- apps/admin/src/pages/ -> public /verify-email (confirm on click) and /reset-password pages; token stripped from the URL on load
- Railway env: APP_LINK_BASE_URL now the Vercel admin URL (email links are web pages, not drukbooking://)

## Remaining
- [ ] Users: GET /users/me/bookings (Phase 3), notifications list/read (with Notifications module)
- [ ] Developer: create Resend account, verify a sending domain, set RESEND_API_KEY + MAIL_FROM on Railway (until then production mail is dropped)
- [ ] Venues module: registration, document upload (S3), pending -> approved/rejected/suspended, audit logging
- [ ] Super admin approval endpoints + emails
- [ ] Notifications module (rows + Expo push sender, preferences)
- [ ] Seed script (super admin, sample venues)
- [ ] Venue-isolation 403 integration tests once venue routes exist (guard unit-tested already)
- [ ] Swagger docs generated; OpenAPI -> packages/shared client generation wired
- [ ] Migrate railway.json to .railway/railway.ts before 2027-01-01 (railway config migrate, then cutover) (from Phase 1)
- [ ] Admin web auth via httpOnly cookies + CSRF (security.md); mobile keeps Bearer. Needed by Phase 5 admin pages.

## Gotchas
- Prisma 7 loads its query compiler via dynamic import: Jest tests that query the DB need node --experimental-vm-modules (test:int does this).
- @nestjs/jwt 12 is ESM-only: stay on 11.x with NestJS 11.
- Clients must serialize refresh calls: two parallel refreshes with the same token count as reuse and end the session.
- Windows pnpm EPERM on rename: just rerun the install.
- @nestjs/bullmq 12 is ESM-only: stay on 11.x. BullMQ connections need maxRetriesPerRequest null.
- Resend onboarding@resend.dev only delivers to the Resend account owner: real users need a verified domain.
- APP_LINK_BASE_URL must be http(s): mail clients do not open custom-scheme links.
- Tests must never touch the local DB: prisma.config.ts only loads .env when DATABASE_URL is unset.
- userId/venueId only from JWT. Test this explicitly.
- Rate-limit auth endpoints separately and strictly.
- Do not return password_hash or token hashes anywhere.
