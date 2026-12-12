# Druk Booking: progress.md (router)
Last updated: 2026-12-12. Keep under 100 lines. Details live in docs/, never duplicate them here.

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
- Active phase: 6 Sports expansion -> docs/phases/phase-6-sports.md (Phase 5 code done 2026-12-13; Phase 4 open items wait on external accounts)
- Last completed (2026-12-13): Phase 2 closed with the admin web session (httpOnly cookies + CSRF, Vercel /api proxy, admin sign-in). Phase 3 core: halls/courts, schedules and slots, Redis holds + DB guard, bookings with idempotency, expiry sweep, signed QR tickets and scanning, realtime seat sockets, k6 script, richer sample seed, lifecycle job (ACTIVE/COMPLETED). Phase 3 closed. Phase 4 started: payment pipeline (provider interface, mock provider, signed webhooks with dedup, verify, reconcile, circuit breaker, late-payment refunds) and refunds (venue policies with booking snapshots, customer and venue cancellations, durable retried refunds), venue payout ledger (revenue reports, frozen payout statements, mark paid), manual venue subscriptions (paid periods, void, past-due list), payment amount mismatches surfaced to the super admin, subscription reminders (in-app + email), Gate A run (6 of 7, Sentry DSN open). Phase 5 started: admin dashboard navigation, venue profile page, schedules page (halls/courts, showtimes, court slots), ticket scan page, super-admin venue review, revenue/payouts, subscriptions and mismatch pages, venue bookings API (GET /venues/:venueId/bookings) and venue admin Bookings and sales page, super admin users API (search, suspend/reactivate) and Users page, support tickets API (customer threads, admin queue) and Support page, mobile auth (secure token storage, sign in, register, verify notice, forgot password, theme tokens), mobile tabs with home venue grid and profile, mobile venue detail with day picker and showtimes, mobile seat map with live updates and seat holds, held-booking screen with checkout (methods endpoint, mock and redirect) and QR ticket, My bookings tab with paid cancellation and refund preview, Notifications tab with unread badge, mobile Help (support tickets), admin 6-month trend charts (venue earnings, platform fee), seat blocking API and admin seat editor (block a row or house seats per showtime), movie catalogue (API, admin Movies page and film picker, mobile Now showing and film screen), court slot grid, offline cache with calm retry, language choice, mobile push with deep links (token removed on sign-out), Maestro flows, admin landing page and sky/glass redesign, mobile restyle to the same look with a browser preview. Phase 5 code complete.
- NEXT ACTION: Phase 6 venue settings for football and basketball: per-venue slot length, opening hours and pricing rules (peak/off-peak) in venue_settings, used by slot generation; API under apps/api/src/modules/venues/ and apps/api/src/modules/schedules/schedules.service.ts (createSlots), then admin in apps/admin/src/pages/SchedulesPage.tsx. Reuse the slot engine; no new locking code.
- Blockers (developer): create a free Sentry project and set SENTRY_DSN on Railway (last open Gate A item); set the Railway health check path to /api/v1/health. Review open Dependabot PRs 1-4 and 10-14. Finish the super admin password from the reset email, then try the admin sign-in on Vercel. No domain until funding: mail reaches only the Resend account owner. No S3 bucket yet: venue uploads return 503 on Railway. MOCK_PAYMENTS=true on Railway since 2026-12-13 (fake payments for testing; anyone can confirm a booking without paying, so set it to false before real users; Stripe needs a free test account). SonarCloud: actions are pinned and generated files excluded; review the remaining findings in the SonarCloud UI (test passwords, mobile localhost http). Dzongkha app strings need a native speaker (apps/mobile/src/i18n/locales/dz.json is empty; English shows meanwhile). Push: add FCM (Android) and APNs (iOS) credentials in EAS, then build a new development client (expo-notifications, AsyncStorage and expo-linear-gradient are new native modules; Expo Go already has them). Onboard one real cinema and one futsal court (last Phase 5 item). Live API has no venues: optionally run the sample seed there (SEED_SAMPLE_DATA=true) for demos and Maestro runs.

## Phase map
| # | Phase | Status | Detail file | Key files |
|---|-------|--------|-------------|-----------|
| 0 | Validation and business setup | IN PROGRESS | docs/phases/phase-0-validation.md | docs/business.md |
| 1 | Foundation (monorepo, CI, health) | DONE | docs/phases/phase-1-foundation.md | turbo.json, docker-compose.yml, .github/workflows/ci.yml |
| 2 | Core backend (auth, venues, schema) | DONE | docs/phases/phase-2-core-backend.md | apps/api/prisma/schema.prisma, apps/api/src/modules/auth |
| 3 | Booking engine (seats, slots, locks, QR) | DONE | docs/phases/phase-3-booking-engine.md | apps/api/src/modules/bookings |
| 4 | Payments and subscriptions | IN PROGRESS | docs/phases/phase-4-payments.md | apps/api/src/modules/payments |
| 5 | Launch verticals UI (cinema + futsal) | DONE | docs/phases/phase-5-launch-verticals.md | apps/mobile/app, apps/admin/src/pages |
| 6 | Sports expansion (football, basketball) | IN PROGRESS | docs/phases/phase-6-sports.md | apps/api/src/modules/schedules |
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
