# Phase 6: Sports expansion (football, basketball)
Status: IN PROGRESS
Goal: Football ground and basketball court booking on the existing slot engine.

## Done
- Nothing yet.

## Remaining
- [ ] Venue types football and basketball: venue_settings (slot_duration, pricing rules, opening hours)
- [ ] Reuse slot booking engine; no new locking code
- [ ] Mobile screens: football/ and basketball/ using shared slot components
- [ ] Admin: slot templates, bulk availability, per-venue pricing
- [ ] Tests: slot overlap, venue timezone boundaries
- [ ] Onboard 2 to 3 sports venues

## Gotchas
- If this phase needs new core booking code, the engine abstraction from Phase 3 is wrong: fix the engine, do not fork it.
