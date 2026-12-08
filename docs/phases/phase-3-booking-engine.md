# Phase 3: Booking engine (cinema seats and futsal slots)
Status: TODO
Goal: Race-safe seat/slot booking with signed QR tickets and real-time seat maps. Backend only; UI is Phase 5.

## Done
- Nothing yet.

## Remaining
- [ ] Schedules + seats modules: cinema seat maps, futsal slot model (tstzrange + exclusion constraint)
- [ ] Redis lock service: SET NX PX (10 min), safe release script, TTL extension (+5 min on provider downtime)
- [ ] Bookings module: create, confirm, cancel; DB transaction; Idempotency-Key handling (idempotency_keys table)
- [ ] Lock-expiry job and abandoned-booking cleanup (BullMQ)
- [ ] QR service: HMAC-signed token with key id; POST /tickets/scan marks used atomically
- [ ] Realtime gateway (Socket.io) fed by Redis pub/sub; polling endpoints for slots
- [ ] Platform fee / venue amount calculation (integer minor units)
- [ ] Tests: concurrency (Testcontainers), constraints without Redis, QR forgery/double scan, idempotent retry
- [ ] k6 script in apps/api/test/load/ for one-seat contention

## Gotchas
- Postgres decides, Redis only speeds things up: constraints must hold with Redis flushed.
- Never read-then-write for availability; use atomic statements.
- Seat state changes must publish to Redis pub/sub or maps go stale.
