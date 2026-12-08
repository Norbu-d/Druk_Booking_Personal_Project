# Testing plan

## Stack
Jest (api), Vitest (admin), React Native Testing Library (mobile units), Supertest (HTTP), Testcontainers (real Postgres + Redis), fast-check (property tests), k6 (load), Maestro (mobile E2E), Playwright (admin E2E), Stripe CLI (webhook replay).

## Must-have tests (by risk)
1. Seat/slot locking: N parallel requests for one seat -> exactly one booking, others 409 SEAT_LOCKED, DB consistent afterwards. Property test: confirmed bookings never exceed capacity.
2. DB constraints: direct inserts that violate unique/exclusion/CHECK rules must fail even with Redis bypassed.
3. Webhook idempotency: same event twice, out-of-order events, forged signature -> exactly one booking and one payment row.
4. Payment crash recovery: paid but unconfirmed booking is confirmed by the reconcile job.
5. Multi-tenancy: venue admin vs another venue's data -> 403 on every venue-admin and shared endpoint.
6. Auth: refresh rotation, reuse detection, expired token, role escalation attempts, rate limit on login.
7. Events lifecycle: job flips SCHEDULED/ACTIVE/ENDED at the boundaries (use a fake clock); idempotent when run twice.
8. QR: forged token rejected, second scan rejected, expired/cancelled booking rejected.
9. Timezones and money: bookings near midnight and DST-free Bhutan time, plus one other timezone; no float arithmetic.
10. Smoke E2E (runs before every deploy): register -> browse -> book -> pay -> receive QR.

## CI order
lint -> typecheck -> unit -> integration (Testcontainers) -> build -> smoke E2E on staging. Load tests run manually before each gate (docs/gates.md), not on every PR.

## Rules
- Every bug fix adds a regression test first.
- Aim for high coverage on bookings, payments, auth, seats; do not chase a global percentage.
- Maestro flows for: login, book a seat, book a futsal slot, view QR.
