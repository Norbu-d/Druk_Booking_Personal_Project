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
- apps/api/prisma/migrations/*_venue_submitted_at -> venues.submitted_at (PENDING + null = draft, set on submit)
- packages/shared/src/venues.ts, pagination.ts -> venue enums and schemas, upload limits (jpg/png/webp, 5 MB, 12 docs), cursor page schema; venue/document/storage error codes
- apps/api/src/storage/ -> StorageService: S3-compatible presigned PUT (type + size signed) and GET, in-memory under test, disabled (503) when S3_BUCKET unset; image magic-byte sniffing
- apps/api/src/modules/audit/ -> AuditService, writes audit_logs inside the caller's transaction
- apps/api/src/modules/venues/ -> owner: register draft, GET/PATCH/DELETE /venues/mine, submit (needs license + owner ID, emails super admins); documents upload-url, confirm (key scoped to venue, size, magic bytes), delete
- apps/api/src/modules/venues/ -> public GET /venues (approved, type/city filter, cursor) and /venues/:id; PATCH /venues/:id (VenueScoped contact details)
- apps/api/src/modules/venues/ -> super admin: review queue, detail, audited document view link; approve (owner -> VENUE_ADMIN), reject, suspend, reinstate as conditional updates + audit + owner email
- apps/api/src/jobs/mail/templates.ts -> venue-submitted/approved/rejected/suspended/reinstated (escaped, no auth footer)
- apps/api/test/integration/venues.int.spec.ts -> 10 tests incl. venue-isolation 403 and mass-assignment; 25 integration tests total, all green
- apps/api/src/scripts/seed.ts -> idempotent seed: create or promote SUPER_ADMIN (SEED_SUPER_ADMIN_*), sample approved venues (SEED_SAMPLE_DATA, refused in production); compiled into dist so it runs on Railway via railway ssh; 4 integration tests (29 total)
- .railway/railway.ts -> Railway service config as code (partial druk-api, variables unmanaged); railway.json removed after cutover
- packages/shared/src/notifications.ts -> notification types, configurable subset, inbox/mark-read/preferences schemas
- apps/api/src/modules/notifications/ -> notify() (inbox rows + push job, respects preferences, never fails the caller); inbox list/unread-count/mark-read; preferences; venue decisions notify the owner
- apps/api/src/jobs/push/ -> push queue (3 attempts, failed jobs kept), PushProcessor (batches of 100, deletes DeviceNotRegistered tokens), ExpoPushClient (optional EXPO_ACCESS_TOKEN)
- apps/api/test/integration/notifications.int.spec.ts -> 5 tests (34 integration total); src/jobs/push/push.spec.ts unit tests
- apps/api/src/openapi.ts, common/dto/responses.ts -> OpenAPI from controllers + shared Zod schemas; every route declares its response (@ZodResponse), errors documented as ErrorResponse, public routes security []; Swagger UI at /api/docs (not production)
- apps/api/src/scripts/openapi.ts -> writes packages/shared/openapi.json; drift unit test + CI step (pnpm api:generate, git diff)
- packages/shared/src/api/ -> generated schema.ts + createApiClient (openapi-fetch, bearer middleware), exported as @druk/shared/api

## Remaining
- [ ] Users: GET /users/me/bookings (Phase 3)
- [x] Resend account + RESEND_API_KEY (sending access) on Railway; mail verified sent 2026-12-09
- [ ] Developer (after funding): verify a sending domain and set MAIL_FROM (until then mail reaches only the Resend account owner)
- [x] Venues module: registration, document upload (S3), pending -> approved/rejected/suspended, audit logging
- [x] Super admin approval endpoints + emails
- [x] Notifications module (rows + Expo push sender, preferences)
- [ ] Push receipts: poll Expo receipts ~15 min after sending and drop DeviceNotRegistered tokens found there; rich (image) pushes
- [x] Seed script (super admin, sample venues)
- [x] Production SUPER_ADMIN created with the seed (random password generated in the container; owner sets theirs via forgot-password)
- [ ] Developer: S3-compatible private bucket for staging (S3_* vars on Railway + CORS PUT/GET from the admin origin); until then uploads answer 503 and venues cannot be submitted
- [ ] Local S3 server in docker-compose (MinIO images left Docker Hub; RustFS 1.0.7 is a candidate) + one test against real S3 signing
- [ ] Public venue cover photos (registration documents are private, never public)
- [x] In-app notifications for venue decisions (with Notifications module)
- [x] Venue-isolation 403 integration tests once venue routes exist (guard unit-tested already)
- [x] Swagger docs generated; OpenAPI -> packages/shared client generation wired
- [ ] Mobile and admin: switch existing fetch calls to createApiClient (with Phase 5 screens)
- [x] Migrate railway.json to .railway/railway.ts before 2027-01-01 (from Phase 1)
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
- AWS SDK v3 default checksums break presigned PUTs and non-AWS providers: keep requestChecksumCalculation WHEN_REQUIRED.
- Presigned PUT signs Content-Length: the declared sizeBytes must equal the file size (browsers set the header themselves).
- S3StorageService is so far tested only via the in-memory fake, never against a real bucket.
- Integration suites share one DB: give each spec file its own email domain.
- Venue-admin routes must check the venue is APPROVED: suspended admins keep their role and vid.
- pnpm "unexpected virtual store" here: run pnpm install from D:/ (capital) with --config.confirmModulesPurge=false once.
- Seed runs from dist (pnpm db:seed builds first); there is no tsx/ts-node in the repo.
- Railway config changes reach the platform only via railway config plan/apply, not on git push. The IaC partial name must match [a-zA-Z0-9._-]+.
- Run one-off commands in the container with railway ssh; send them base64-encoded from PowerShell or the quoting breaks.
- Setting Railway variables from PowerShell 5.1: pipe to --stdin adds an invisible BOM (key fails re_ check); pass --set NAME=value instead.
- nestjs-zod createZodDto cannot take a z.union: use one object with optional fields + refine.
- @ZodResponse without status documents a "default" response, which clients treat as the error type: always pass status.
- Response DTO class names become OpenAPI schema names: keep them all in common/dto/responses.ts so they stay unique.
- apps/api builds with node16 module resolution: no relative dynamic import() without .js; set env in a first side-effect import instead (scripts/openapi-env.ts).
- After editing versions in any package.json, run pnpm install: CI and the Railway image use --frozen-lockfile and fail on a stale lockfile.
