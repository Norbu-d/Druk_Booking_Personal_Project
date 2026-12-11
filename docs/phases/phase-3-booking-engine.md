# Phase 3: Booking engine (cinema seats and futsal slots)
Status: DONE (2026-12-12); open follow-ups below belong to Phase 4/5 or are developer tasks
Goal: Race-safe seat/slot booking with signed QR tickets and real-time seat maps. Backend only; UI is Phase 5.

## Done
- apps/api/prisma/migrations/*_booking_engine -> resources table, schedules.resource_id, bookings.expires_at; exclusion constraint (no overlapping schedules per resource, btree_gist), live resource name unique, pending-needs-expiry CHECK
- packages/shared/src/bookings.ts -> seat layout, resource, schedule, slot generation, booking, ticket scan schemas; SEAT_LOCK_MINUTES, MAX_SEATS_PER_BOOKING, IDEMPOTENCY_HEADER; booking/ticket/idempotency error codes
- apps/api/src/modules/schedules/ -> resources (halls with layouts, courts booked whole), schedules (seats copied from layout with per-type prices), court slot generation in the venue timezone (zoned-time.ts), cancel only while nothing is held; public schedule list (keyset on start time) and live seat map
- apps/api/src/modules/bookings/seat-lock.service.ts -> Redis SET NX PX holds via Lua (all-or-nothing acquire, owner-checked release and extend), fails open
- apps/api/src/modules/bookings/ -> create (lock, lazy-expire stale holds, conditional capacity update, insert; unique index as final guard), confirm (mock payment, Payment row, QR token, notification), cancel (PENDING), get, GET /users/me/bookings
- apps/api/src/modules/bookings/booking-holds.service.ts, booking-sweep.processor.ts -> hold release shared by expiry/cancel; BullMQ repeatable sweep every 30 s (bookings queue)
- apps/api/src/common/idempotency/ -> @Idempotent() interceptor on the idempotency_keys table
- apps/api/src/modules/bookings/ticket-signer.service.ts + POST /tickets/scan -> HMAC tokens with key ids (QR_SIGNING_KEYS), used-once conditional update
- apps/api/src/modules/bookings/fees.ts -> platform fee / venue amount split (half up, parts add up)
- apps/api/src/modules/bookings/seat-events.service.ts -> seat changes published to Redis channel seats:<scheduleId>
- apps/api/test/integration/bookings.int.spec.ts -> 15 tests: overlap, slots, venue isolation, idempotent replay/reuse, Redis flushed, 8-way race with and without Redis, confirm, cancel, sweep + lazy expiry, schedule cancel, QR double scan and forgery (57 integration total)
- apps/api/src/modules/bookings/seats.gateway.ts -> Socket.io namespace /seats (websocket only, public): join/leave one schedule room; each instance psubscribes Redis seats:* and forwards; realtime.int.spec.ts (2 tests, 59 integration total)
- packages/shared/src/bookings.ts SEAT_SOCKET, seatUpdateSchema -> the socket contract for mobile
- apps/api/src/scripts/seed.ts -> sample data now also: Hall 1 (58 seats, VIP row) with 3 showtimes, Court 1 with 32 hourly slots, customer1..20@sample.invalid
- apps/api/test/load/seat-contention.js -> k6: 20 customers, one seat, threshold exactly one winner and no 5xx (local only; k6 not installed here yet)
- apps/api/src/modules/bookings/schedule-lifecycle.service.ts -> every 30 s with the sweep: schedules UPCOMING -> ACTIVE -> COMPLETED, CONFIRMED bookings -> COMPLETED after the end (unlocks reviews); 16 booking tests, 60 integration total
- Railway env: QR_SIGNING_KEYS set (random, kid k1); MOCK_PAYMENTS unset (confirm answers 403 there)

## Remaining
- [ ] Hold extension (+5 min when the payment provider is down): SeatLockService.extend exists; wire with Phase 4 payments (also move bookings.expires_at)
- [ ] Run the k6 script once locally (install k6) and record the p95 here
- [ ] Venue admin views: bookings per schedule, manual cancel with refunds (Phase 4/5)
- [ ] Staff accounts that can scan tickets without full venue admin rights

## Gotchas
- Postgres decides, Redis only speeds things up: constraints must hold with Redis flushed.
- Never read-then-write for availability; use atomic statements.
- Seat state changes must publish to Redis pub/sub or maps go stale.
- Prisma has no error code for exclusion violations: detect them by constraint name (common/db-errors.ts).
- schedules.available_count counts held seats too: every hold release must give capacity back in the same transaction.
- Booking ids are generated in the app (common/uuid7.ts) because the id is the Redis lock owner before the insert.
- Vercel rewrites do not carry websockets: anything browser-side that needs seat sockets connects to the Railway URL directly (public data, no cookies).
- QR_SIGNING_KEYS is required in production; locally unset means a per-process key (old tickets fail after a restart).
