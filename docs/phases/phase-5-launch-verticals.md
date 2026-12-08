# Phase 5: Launch verticals UI (cinema + futsal)
Status: TODO
Goal: Usable admin panel and mobile app for the first two verticals, ready for the first partner venues.

## Done
- Nothing yet.

## Remaining
Admin (apps/admin/src/pages):
- [ ] Auth, venue profile, movie management, showtime scheduling, futsal slot setup
- [ ] Bulk seat editing, bookings list, revenue dashboard (Recharts), refund policy settings
- [ ] Ticket scan screen for venue staff (calls POST /tickets/scan)
- [ ] Super-admin: venue approvals, users, revenue, support tickets
Mobile (apps/mobile/app):
- [ ] Auth, home, movie list/detail, real-time seat map, futsal slot picker
- [ ] Booking flow with refund-policy consent, payment, QR ticket screen, my bookings, notifications
- [ ] i18n (en + dz) for onboarding, booking, payment; push deep links
- [ ] Offline cache for recent venues; calm retry UI on poor network
- [ ] Maestro flows: login, book seat, book futsal slot, view QR
- [ ] Onboard one cinema and one futsal court (Thimphu or Phuentsholing)

## Gotchas
- Use the generated API client from packages/shared, not hand-written fetches.
- Stop sockets/polling when leaving the booking screen.
- Keep strings in i18n files from the first screen.
