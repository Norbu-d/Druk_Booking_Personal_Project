# Phase 7: Archery and events
Status: TODO
Goal: Archery range booking and the events/concert module (lifecycle + ticket types).

## Done
- Nothing yet.

## Remaining
- [ ] Archery range booking on the slot engine (lane/range as resource)
- [ ] Events module + endpoints (docs/api.md)
- [ ] Lifecycle job in apps/api/src/jobs: every 15 min SCHEDULED -> ACTIVE -> ENDED, idempotent
- [ ] Push "tickets open" when an event turns ACTIVE
- [ ] General admission: atomic sold-count update with CHECK constraint (Redis hold optional)
- [ ] Seated events: reuse seat map and Socket.io locking
- [ ] Admin events page; mobile events/ feed (ACTIVE only, cursor paginated)
- [ ] Tests: lifecycle boundaries with fake clock, oversell race, ended events hidden but kept

## Gotchas
- Notify window is configurable per event, never hardcoded.
- A general-admission rush must not oversell: the DB check is the guard.
