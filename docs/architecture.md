# Architecture

Modular monolith (one NestJS deployable). Split into services only if a module proves it needs independent scaling.

## Target folder structure
```
druk-booking/
  CLAUDE.md  progress.md  turbo.json  pnpm-workspace.yaml  docker-compose.yml  .env.example
  .claude/commands/        start.md, wrapup.md
  .github/                 workflows/ci.yml, dependabot.yml
  apps/
    api/                   NestJS
      prisma/              schema.prisma, migrations/ (incl. hand-written SQL constraints), seed.ts
      src/
        main.ts, app.module.ts
        config/            Zod-validated env
        common/            guards/ decorators/ filters/ interceptors/ pipes/ middleware/ (request-id)
        prisma/  redis/    clients and modules
        health/            GET /api/v1/health
        modules/           auth users venues schedules seats bookings payments events
                           notifications reviews admin support subscriptions
        jobs/              BullMQ processors: event-lifecycle, notifications, email, qr, payment-reconcile, lock-expiry
        realtime/          Socket.io gateway (seat maps)
      test/                integration/ e2e/ load/ (k6)
    mobile/                Expo
      app/                 (auth)/ (tabs)/ movies/ futsal/ football/ basketball/ archery/ events/ booking/
      src/                 components/{ui,booking,seatmap,venue}  hooks/  stores/  lib/  i18n/ (en, dz)
    admin/                 Vite + React
      src/                 pages/{auth,dashboard,venues,schedules,events,bookings,revenue,support}  components/ hooks/ services/
  packages/
    shared/                Zod schemas, enums, error codes, generated API client (single source of types)
    config/                tsconfig base, eslint config
  infra/                   Terraform or CDK (Phase 9)
  docs/                    this folder
```

## How modules connect
- auth + users: issue JWTs; guards (JwtGuard, RolesGuard, VenueScopeGuard) in common/ are used by every module.
- venues: owns approval status; schedules, events, reviews and subscriptions hang off venue_id.
- seats: availability and locking primitives (Redis lock + DB constraint). No HTTP logic of its own beyond reads.
- bookings: the orchestrator. Calls seats (lock), payments (charge), then confirms, then enqueues qr + notification jobs.
- payments: PaymentProvider interface with mock, stripe, mbob adapters. Webhook handler is idempotent and calls bookings.confirm.
- events: lifecycle job flips SCHEDULED -> ACTIVE -> ENDED; reuses seats (seated) or a counter (general admission).
- notifications: stores rows, enqueues push via Expo; respects user preferences.
- realtime: Socket.io gateway fed by Redis pub/sub when seat state changes.
- admin: super-admin queries only (approvals, bans, revenue, support).
- packages/shared is imported by api, mobile and admin. Nothing imports from apps/*.

## Booking flow (cinema, futsal, seated event)
1. Client selects seat/slot -> POST /bookings with Idempotency-Key.
2. seats takes Redis lock (SET NX PX 10 min), publishes seat state, returns pending booking.
3. Client pays -> POST /payments/initiate (idempotent) -> provider.
4. Webhook or verify call -> payments records transaction once -> bookings confirm in a DB transaction (unique constraint is the final guard).
5. Jobs: signed QR generated, push + email queued. Realtime marks seat booked.
6. Lock expiry job releases abandoned locks. Payment-reconcile job confirms paid-but-unconfirmed bookings after a crash.

## Runtime
Redis: locks, rate limiting, BullMQ, pub/sub. Postgres: all durable truth. S3: images. Sentry + pino + OpenTelemetry: observability.
