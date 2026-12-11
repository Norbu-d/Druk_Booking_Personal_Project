# Decisions: chose X over Y because Z
Status: DECIDED = in the original plan. PROPOSED = added in the 2026-12-08 review; reverse any you disagree with.

## Core stack
- DECIDED TypeScript + Turborepo monorepo over polyrepo: shared types, one PR per feature.
- PROPOSED pnpm over npm workspaces: faster, strict dependency isolation, good Turborepo support.
- DECIDED NestJS + Prisma + PostgreSQL + Redis: structure for a solo dev, strong typing, relational integrity for bookings.
- DECIDED Expo Dev Build over Expo Go: push, camera and native libs work; EAS cloud builds.
- DECIDED TanStack Query over raw Axios: caching, retries, offline-friendly.
- DECIDED Modular monolith over microservices: one deployable is far easier to run alone.

## Changes proposed in review
- PROPOSED BullMQ over Bull: Bull is in maintenance mode; BullMQ is the maintained successor (@nestjs/bullmq).
- PROPOSED Zod via nestjs-zod over class-validator: one schema set shared with mobile and admin through packages/shared.
- PROPOSED argon2id over bcrypt: OWASP's first choice. bcrypt cost 12 is acceptable if argon2 causes build issues.
- PROPOSED refresh-token rotation with reuse detection (hashed tokens in DB) over plain 7-day refresh tokens: limits stolen-token damage.
- DECIDED admin web session = httpOnly Secure SameSite=Strict cookies (__Host- access, __Secure- refresh scoped to /api/v1/auth/web) + double-submit CSRF header on unsafe methods; mobile keeps Bearer and needs no CSRF. Bearer wins when both are sent.
- DECIDED the admin calls the API same-origin through a Vercel rewrite (/api/* -> Railway; Vite proxy in dev) over cross-site CORS cookies: vercel.app and railway.app are different sites and Safari/Firefox block third-party cookies. Keep the proxy after a domain is bought (host-only CSRF cookie must stay readable by the admin page).
- PROPOSED DB constraints as the source of truth over Redis-only locking: Redis lock is an optimization, Postgres decides.
- PROPOSED sports slots as bookings with a tstzrange + exclusion constraint (hand-written SQL migration) over pre-generating a seat row per slot: overlap is impossible by construction, less data to manage. Prisma cannot express it, so raw SQL.
- PROPOSED Redis-only lock state; drop locked_by/locked_until from the seats table: avoids two places disagreeing.
- PROPOSED money as integer minor units (chhertum for BTN) + currency code over decimals/floats: no rounding bugs, ready for other currencies.
- PROPOSED UTC timestamps + venue IANA timezone over local-time storage: required for any second market.
- PROPOSED PaymentProvider interface over calling Stripe/mBoB directly: swap or add providers per country without a rewrite.
- PROPOSED generated API client (OpenAPI -> packages/shared) over hand-written fetchers: types cannot drift from the backend.
- PROPOSED Jest for apps/api, Vitest for apps/admin: Jest is Nest's default (fewer decorator/SWC issues); Vitest is native to Vite.
- PROPOSED NestJS 11 (CommonJS) + TypeScript 6 over NestJS 12 + TypeScript 7 (2026-12-08): Nest 12 is ESM-only and ts-jest does not support TS 7 yet; upgrade later as its own task.
- PROPOSED Prisma 7.10 (last stable) over Prisma 8 release candidates: no RC dependencies in the booking core.
- PROPOSED NativeWind 4.2 + Tailwind 3 in mobile, Tailwind 4 in admin (2026-12-08): NativeWind 5 is RC; revisit when it is stable.
- PROPOSED dz locale falls back to English until a native speaker supplies translations, over machine-guessed Dzongkha.
- PROPOSED Dependabot ignores majors for NestJS, TypeScript, Prisma and Expo SDK/minor for Expo: those upgrades are planned tasks, not drive-by PRs.
- PROPOSED Testcontainers over mocking Postgres/Redis: lock and constraint tests need the real thing.
- PROPOSED k6 (load), Maestro (mobile E2E), Playwright (admin E2E).
- PROPOSED ECS Fargate over raw EC2 for production: rolling deploys and restarts without managing servers.
- PROPOSED defer read replicas until metrics show read pressure (~500 bookings/day does not need them). Keep RDS Multi-AZ for failover.
- PROPOSED Terraform (or CDK) from Phase 9: environments reproducible, no console clicking.
- PROPOSED pino + OpenTelemetry + Sentry over console.log: structured logs with request IDs, traces, error alerts.
- PROPOSED HMAC-signed QR with key id for MVP, Ed25519 later if venues need offline scanning (patchy connectivity).
- PROPOSED manual collection of the Nu 200/month subscription in MVP (super admin marks paid) over building billing early.
- PROPOSED separate payment phase (Phase 4) over bundling payments into the cinema phase: it is the riskiest area and needs its own tests.
- PROPOSED i18n (i18next, en + dz) from the first screen over retrofitting later.
- PROPOSED one venue per VENUE_ADMIN (venues.admin_user_id unique) over many: the JWT carries a single venueId.
- PROPOSED opaque random refresh tokens stored as SHA-256 over signed refresh JWTs: revocable, no second secret. JWT_REFRESH_SECRET dropped.
- PROPOSED email must be verified before login; register/forgot/resend always return the same 202 (no account enumeration).
- PROPOSED booking_seats.is_active + partial unique index over a cross-table rule: one live booking per seat enforced by Postgres.
- PROPOSED venue status REJECTED (with reason) and commission in basis points (800 = 8%).
- DECIDED mobile UI: dark theme with amber accent, rounded glass cards, pill buttons and floating pill tab bar (details in docs/phases/phase-5-launch-verticals.md), set by the developer 2026-12-09.
- DECIDED venue draft = PENDING with submitted_at null, then an explicit submit, over a DRAFT enum value: Postgres cannot use a new enum value in the migration that adds it.
- DECIDED the venue owner stays USER until approval and manages the registration at /venues/mine (looked up by JWT user); approval sets role VENUE_ADMIN, effective at the next token refresh.
- DECIDED documents upload straight to an S3-compatible private bucket via presigned PUT (type and size signed), then a confirm step that checks size and magic bytes, over proxying files through the API.
- DECIDED storage is optional config (503 STORAGE_UNAVAILABLE when S3_BUCKET is unset) so dev and staging run without paid storage until funding.
- DECIDED withdrawing a venue is a hard delete, only if never approved (no bookings can exist); approved venues close through support.
- DECIDED suspension keeps the VENUE_ADMIN role; venue-admin routes must check the venue is APPROVED.
- DECIDED notification preferences cover only optional types (reminder, promotion, new venue, event tickets open); switched off means no inbox row and no push. Booking confirmed, cancellation and system always go out.
- DECIDED one push job per notify() call, tokens read at send time, Expo HTTP API without the SDK; DeviceNotRegistered tickets delete the token. Push receipts are not polled yet.
- DECIDED every response is declared with @ZodResponse and validated by ZodSerializerInterceptor (unknown fields stripped, mismatch = logged 500) over unchecked controller returns: docs, types and runtime stay in one schema and internals cannot leak.
- DECIDED typed client = openapi-typescript types + openapi-fetch, exported as @druk/shared/api, over a generated SDK class: tiny, no codegen runtime; CI fails when openapi.json or schema.ts is stale.
- DECIDED Swagger UI only outside production; the committed openapi.json is the public contract.
