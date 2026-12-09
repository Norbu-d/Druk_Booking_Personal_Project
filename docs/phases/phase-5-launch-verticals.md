# Phase 5: Launch verticals UI (cinema + futsal)
Status: TODO
Goal: Usable admin panel and mobile app for the first two verticals, ready for the first partner venues.

## Mobile visual direction (agreed 2026-12-09; style reference only, Druk Booking content and branding)
- Dark theme: near-black background with a soft warm olive/gold glow at the top of each screen.
- Primary accent: amber/golden yellow. Primary actions are amber pill buttons with dark text and a trailing icon; secondary action is a white pill (e.g. Cancel next to an amber Next).
- Surfaces: dark translucent rounded cards (large radius, ~24) with a faint 1px border; 2-column card grid for lists (e.g. venues, movies).
- Type: very large light-weight numerals/headlines for key values (price, date, seat count); small muted grey labels above values.
- Inputs: dark rounded fields with a small label above the value, dropdown chevron in amber; outlined variant for secondary fields.
- Status: green and red small chips for positive/negative states (available/booked, paid/failed).
- Navigation: floating pill-shaped bottom tab bar with icon-only tabs, active tab in a lighter circle.
- Promo banner card (e.g. deals, new venue) with gradient and a small amber pill CTA; activity lists as rounded rows with a circular icon, title, muted subtitle and right-aligned amounts.
- Implement as NativeWind theme tokens (colors, radius, fonts) in apps/mobile/tailwind.config.js before building screens; admin web stays light unless decided otherwise.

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
