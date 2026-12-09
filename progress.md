# Druk Booking: progress.md (router)
Last updated: 2026-12-10. Keep under 100 lines. Details live in docs/, never duplicate them here.

Goal: One mobile app where people in Bhutan book cinema, futsal, sports, archery, event and hotel slots, run as a
self-sustaining business before graduation (~18 months), built so it can be ported to other markets later.

## Stack (why: docs/decisions.md)
- Monorepo: pnpm + Turborepo, TypeScript everywhere
- apps/api: NestJS 11, Prisma 7.10, PostgreSQL, Redis, BullMQ, Socket.io, Zod (nestjs-zod), pino
- apps/mobile: Expo Dev Build (not Expo Go), Expo Router, NativeWind, Zustand, TanStack Query, SecureStore, i18next
- apps/admin: Vite + React, Tailwind, TanStack Query, Recharts (Vercel)
- packages/shared: Zod schemas, enums, error codes, generated API client
- Payments: PaymentProvider interface: mock -> Stripe (test) -> mBoB
- Infra: Railway (staging) -> AWS (ECS Fargate, RDS, ElastiCache, S3, CloudFront), Terraform/CDK
- Quality: Jest, Testcontainers, k6, Maestro, Playwright, Sentry, GitHub Actions

## CURRENT STATE (update every session)
- Active phase: 2 Core backend -> docs/phases/phase-2-core-backend.md
- Last completed (2026-12-10): Venues module (draft -> submit -> approve/reject, suspend/reinstate, audited, emailed), optional S3 document uploads, venue-isolation tests, seed script (super admin + sample venues); deployed to Railway, 29 integration tests green.
- NEXT ACTION: Notifications module (notification rows, list/read endpoints, Expo push sender job, preferences) -> apps/api/src/modules/notifications. Railway config migrate is due before 2027-01-01 (phase 2 Remaining).
- Blockers (developer): branch protection on main, close Dependabot PRs 5-9, Expo GitHub base directory apps/mobile. Replace the exposed Resend key with a sending-access key on Railway. Create the production SUPER_ADMIN with the seed via railway ssh. No domain until funding: mail reaches only the Resend account owner. No S3 bucket yet: venue uploads return 503 on Railway.

## Phase map
| # | Phase | Status | Detail file | Key files |
|---|-------|--------|-------------|-----------|
| 0 | Validation and business setup | IN PROGRESS | docs/phases/phase-0-validation.md | docs/business.md |
| 1 | Foundation (monorepo, CI, health) | DONE | docs/phases/phase-1-foundation.md | turbo.json, docker-compose.yml, .github/workflows/ci.yml |
| 2 | Core backend (auth, venues, schema) | IN PROGRESS | docs/phases/phase-2-core-backend.md | apps/api/prisma/schema.prisma, apps/api/src/modules/auth |
| 3 | Booking engine (seats, slots, locks, QR) | TODO | docs/phases/phase-3-booking-engine.md | apps/api/src/modules/bookings |
| 4 | Payments and subscriptions | TODO | docs/phases/phase-4-payments.md | apps/api/src/modules/payments |
| 5 | Launch verticals UI (cinema + futsal) | TODO | docs/phases/phase-5-launch-verticals.md | apps/mobile/app, apps/admin/src/pages |
| 6 | Sports expansion (football, basketball) | TODO | docs/phases/phase-6-sports.md | apps/api/src/modules/schedules |
| 7 | Archery and events | TODO | docs/phases/phase-7-archery-events.md | apps/api/src/modules/events, apps/api/src/jobs |
| 8 | Hardening (security, load, beta) | TODO | docs/phases/phase-8-hardening.md | docs/security.md, docs/testing.md, docs/gates.md |
| 9 | Launch and AWS migration | TODO | docs/phases/phase-9-launch.md | infra/ |
| 10 | Post-launch (hotels, expansion) | TODO | docs/phases/phase-10-post-launch.md | - |

## Conventions (enforce everywhere)
- Validation: Zod schemas live in packages/shared; the API validates every input again (never trust the client). Bad input -> 400.
- Errors: one global filter in apps/api/src/common/filters. Shape {statusCode, message, errorCode, requestId}. errorCode values come from packages/shared (SEAT_LOCKED, VENUE_NOT_FOUND...).
- Auth: access JWT 15 min, refresh 7 days with rotation. userId/venueId/role come ONLY from the JWT. Every route is protected unless marked @Public().
- Roles: USER, VENUE_ADMIN (own venue only, verify with a 403 test), SUPER_ADMIN.
- Money: integer minor units + currency code. Time: UTC in DB, venue IANA timezone for display.
- Lists: cursor pagination only. Important records: soft delete (deleted_at).
- Payment and booking-confirm endpoints require an Idempotency-Key header.
- API prefix /api/v1. Never log tokens, passwords or full emails. CORS whitelist only, never *.

## Docs index (open only when the task needs it)
- docs/architecture.md: folder tree and how modules connect
- docs/decisions.md: chose X over Y because Z (DECIDED vs PROPOSED)
- docs/data-model.md: tables and DB-level rules
- docs/api.md: endpoint list and API conventions
- docs/product.md: flows (locking states, events lifecycle, venue approval, reviews, notifications)
- docs/business.md: revenue, legal, support, localization, global readiness
- docs/security.md, docs/testing.md, docs/gates.md: security plan, test plan, pre-launch gates
- docs/archive/DRUK_BOOKING_PROGRESS.md: original 600-line doc, history only

## Rules for the next AI
1. Read this file, then only the active phase file. Never read the whole repo.
2. Work the NEXT ACTION. Open only files you need (grep or line ranges).
3. Keep command output short (head/tail).
4. No code in progress.md, phase files or docs.
5. Before ending: run /wrapup (updates CURRENT STATE and the phase file).
6. New decision or changed decision: one line in docs/decisions.md, nowhere else.
7. Do not edit docs/archive.
