# Phase 5: Launch verticals UI (cinema + futsal)
Status: DONE (code, 2026-12-13); open: onboard real venues (developer)
Goal: Usable admin panel and mobile app for the first two verticals, ready for the first partner venues.

## Mobile visual direction (changed 2026-12-13 to match the admin web; replaces the dark amber look agreed 2026-12-09)
- Light mist page, white cards with a 1px line border, navy for primary actions and selected chips, saffron only for chosen or held seats and unread dots.
- Sky band: a blue-tinted Bhutan photo at the top of home, sign-in screens and venue pages, with the content on a rounded mist sheet that overlaps it.
- Type: Unbounded (light) for titles, times and totals; system font for body text; sentence case labels, no all-caps.
- Venue cards show the venue cover, or a bundled photo of its kind, with a frosted type chip.
- Floating white pill tab bar, active tab in a navy circle.
- Tokens: apps/mobile/tailwind.config.js (classes) and apps/mobile/src/ui/theme.ts (icon and spinner colours, bundled photos).

## Done
- apps/admin/src/App.tsx -> role-based dashboard: side menu from PAGES, page in the URL hash (#/venue), venue admins land on My venue
- apps/admin/src/lib/venues.ts -> getMyVenue (null when none), updateVenue (changed fields only); session.ts withRefresh exported for page calls
- apps/admin/src/pages/VenueProfilePage.tsx -> venue summary (status, commission, currency, time zone), contact form, refund policy editor with customer-facing preview, shared-schema validation (tests in VenueProfilePage.test.tsx)
- apps/admin/src/pages/SchedulesPage.tsx -> venue admin: showtimes of a chosen day in venue time (sold count, cancel with full refunds), add showtime (ends next day handled, standard + VIP/premium prices in Nu)
- apps/admin/src/pages/SchedulesPage.tsx SlotsForm -> court slots for a date range (opening hours, slot length, price per slot), shown for whole-booked resources
- apps/admin/src/pages/ScanPage.tsx -> ticket scan for venue staff: QR scanners type into the focused field (Enter admits), camera via the browser BarcodeDetector where available, big admit/refuse card with reason, last 10 scans; lib/tickets.ts scanTicket
- apps/admin/src/pages/VenueReviewPage.tsx -> super admin landing page: status tabs with Load more, venue detail (owner, documents via short-lived links, missing required documents), approve, reject/suspend with a reason, reinstate; lib/adminVenues.ts
- apps/admin/src/pages/RevenuePage.tsx -> super admin: month report in Bhutan time (sales, refunds, platform fee, owed to venues), per-venue statements once the month ended (overlap error shown), payouts to pay / paid with bank reference; lib/ledger.ts, time.ts zonedMonthRange/previousMonth
- apps/admin/src/pages/SubscriptionsPage.tsx -> super admin: venues by subscription state (opens on overdue), record months paid (default fee x months, reference), void with reason; lib/subscriptions.ts
- apps/admin/src/pages/RevenuePage.tsx Mismatches -> payments a provider reported with another amount (expected vs reported)
- apps/admin/src/pages/ResourcesPanel.tsx -> halls (lettered rows, seat types) and whole-booked courts: list, add, remove
- apps/admin/src/lib/time.ts + money.ts -> venue-time-zone conversion (Intl, DST safe) and Nu/chhertum formatting and parsing (unit tested)
- apps/admin/src/lib/schedules.ts -> resource and schedule API calls (cursor-following day list); pages/ui.tsx -> shared card, notice, feedback, button styles
- apps/api/src/modules/bookings/bookings.controller.ts VenueBookingsController -> GET /venues/:venueId/bookings for the venue (customer name only, no ticket), in the isolation suite
- apps/admin/src/pages/VenueSalesPage.tsx -> venue admin: month sales and earnings (venue time), bookings newest first with status tabs and Load more (customer name, seats, refunds, admitted time), payout statements and transfer status; lib/sales.ts; ui.tsx Stat shared with RevenuePage
- apps/api/src/modules/users/admin-users.controller.ts -> GET /admin/users (search, role), suspend/reactivate (audited, sessions revoked, sign-in blocked); migration *_user_suspension; test admin-users.int
- apps/admin/src/pages/UsersPage.tsx -> super admin: search by name/email/phone with role filter, Load more, suspend with an audited reason, reactivate (no action on super admins); lib/adminUsers.ts
- apps/api/src/modules/support/ -> customer tickets (own bookings only, threaded replies, resolved tickets reopen on reply, closed stay closed) and the super admin queue (assign to self, reply and resolve with an in-app notification, status); migration *_support_ticket_messages; test support.int
- apps/admin/src/pages/SupportPage.tsx -> super admin: queue tabs (open, resolved, closed), ticket thread with customer and booking, take, reply (resolve by default), close and reopen; lib/support.ts
- apps/mobile/src/lib/session.ts -> mobile session: refresh token in expo-secure-store only, access token in memory, single-flight refresh on 401, offline keeps the stored token, sign-in/register/resend/forgot/sign-out (unit tested); useSession.ts useUser; errors.ts translates errorCodes
- apps/mobile/app/(auth)/ -> sign in, register (shared schema field errors), check your email (resend), forgot password; app/_layout.tsx restores the session at launch; app/index.tsx signed-in placeholder home; src/ui dark kit (Screen glow, Field, PillButton, TextLink, Message); tailwind.config.js theme tokens
- apps/mobile/app/(tabs)/ -> signed-in tabs with a floating pill tab bar (src/ui/TabBar.tsx, Ionicons from @expo/vector-icons): Home (greeting, All/Cinema/Futsal chips, 2-column venue grid with cover or type icon, infinite scroll, pull to refresh, calm retry), Profile (details, API status, sign out); My bookings and Notifications are placeholders; src/lib/venues.ts (unit tested)
- apps/mobile/app/venue/[id].tsx -> venue detail: cover or type icon, location, 7 day chips in venue time, showtimes/slots of the day (time, title, hall, price, seats left or sold out chip), refund policy card; home cards open it; src/lib/venues.ts getVenue + listUpcomingSchedules (cursor-following, UPCOMING only, unit tested)
- apps/mobile/app/schedule/[id].tsx -> seat map: screen bar, lettered rows, seat states (available, your pick, being booked, booked), live updates over Socket.io /seats with 10 s polling fallback, up to 10 seats, taken seats drop out of the pick, hold with an Idempotency-Key reused on retry (SEAT_LOCKED refetches); courts show one Hold this slot card; src/lib/seatMap.ts, seatSocket.ts, bookings.ts (unit tested)
- apps/mobile/app/booking/[id].tsx -> held booking: countdown to expiresAt, seats and total, refund policy the customer accepts, release seats (cancel with Idempotency-Key)
- apps/mobile/app/booking/[id].tsx Checkout -> methods from GET /payments/methods (CASH hidden), refund-policy consent line, initiate with a per-attempt Idempotency-Key (kept only after a network failure), mock completes in-app, redirect opens the provider page and verifies when the app returns, polls every 2 s until CONFIRMED, then a QR ticket (src/ui/QrCode.tsx draws qrcode modules with Views, no native SVG); src/lib/payments.ts (unit tested); API GET /payments/methods (payments.int)
- apps/mobile/app/(tabs)/bookings.tsx -> My bookings: status chips (confirmed, held, completed, cancelled, all), rows with time, venue, seats, amount and status, Load more on scroll, pull to refresh, opens the booking; booking screen CancelPaid -> refund preview from the accepted policy (shared refundFor), confirm dialog, cancel with Idempotency-Key, refunded / refund pending line
- apps/mobile/app/(tabs)/notifications.tsx -> inbox: unread dot, mark one read on open, mark all read, deep links to booking or venue (src/lib/notifications.ts notificationTarget, unit tested); unread badge on the tab bar (polled each minute); app/_layout.tsx clears the query cache whenever the session ends
- apps/mobile/app/support/ -> Help: my requests (status chips, Load more), new request (shared schema errors, linked booking when opened from a booking), thread with support replies marked as the team and a reply box (closed tickets read-only, 30 s refresh); Profile and booking screens link to it; support notifications open the thread; src/lib/support.ts (unit tested), src/ui/BackHeader.tsx
- apps/admin/src/pages/MonthlyChart.tsx -> 6-month column chart in plain HTML (one series in the validated reference blue, clean axis ticks, latest month labelled, hover/focus tooltip with sales and refunds, table view); used on VenueSalesPage (Last 6 months: your earnings) and RevenuePage (platform fee); shared time.ts lastMonths
- apps/api/src/modules/bookings/seat-blocks.service.ts -> PATCH /venues/:venueId/schedules/:scheduleId/seats blocks/unblocks many seats (schedule row lock, partial with skipped list, availableCount kept right, live events); booking create refuses blocked seats; migration *_seat_blocking; tests seat-blocks.int + isolation
- apps/admin/src/pages/SeatEditor.tsx -> venue admin Seats panel on an upcoming showtime: seat grid by row (for sale, blocked, being booked, sold), pick seats or a whole row, block or put back on sale, skipped seats reported; courts get one whole-court toggle; lib/schedules.ts getScheduleDetail + setSeatsBlocked
- packages/shared/src/time.ts + money.ts -> venue time-zone and Nu formatting helpers moved from the admin (admin lib/time.ts and money.ts re-export them) so mobile shares one tested copy

- apps/api/src/modules/schedules/movies.service.ts -> film catalogue per venue (runtime, rating, language, https poster link, synopsis; archive/restore), copied onto showtimes via movieId and kept in step for showtimes not yet started; public GET /movies (now showing, soonest first, ?city=) and /movies/:id (two weeks of showtimes); migration *_movies; tests movies.int + isolation + shared movies.spec
- apps/admin/src/pages/MoviesPage.tsx -> venue admin Movies: add/edit films with poster preview, archived list folded away, upcoming show counts; SchedulesPage film picker sets the end time from the runtime (shared endAfter, formatRuntime)
- apps/mobile/app/movie/[id].tsx -> film screen: poster, runtime/rating/language, venue link, synopsis, showtimes by day; Home Now showing poster row (src/ui/NowShowing.tsx); venue showtimes show posters (src/ui/ShowtimeRow.tsx, DayChips.tsx, Poster.tsx); src/lib/movies.ts (unit tested)
- apps/mobile/src/ui/SlotGrid.tsx -> futsal and other courts: time grid per court on the venue screen, taken slots struck through, tap opens Hold this slot
- apps/mobile/src/lib/offlineCache.ts -> public venue, film and showtime answers persist on the device for 24 h (AsyncStorage; never bookings, tickets or notifications); one quiet retry for network drops and 5xx; refresh on app return; src/ui/LoadState.tsx RetryState and StaleBanner (offline strip over saved content)
- apps/mobile/app/(tabs)/profile.tsx -> language choice English / Dzongkha, remembered (src/i18n restoreLanguage, setLanguage); note shown while dz is untranslated
- apps/mobile/src/lib/push.ts -> Expo push: permission asked once after sign-in, token registered (POST /users/me/push-token), removed on sign-out (new DELETE /users/me/push-token via session beforeSignOut hook), taps open booking/venue/support also from a cold start, incoming pushes refresh the unread badge; builds without the native module run with push off
- apps/mobile/.maestro/ -> Maestro flows login, book-seat, book-slot, view-qr (README: needs sample seed and MOCK_PAYMENTS; pnpm e2e)

- apps/admin/src/pages/Landing.tsx -> public landing page (hero with Tiger's Nest photo, live phone demo of the app screens, venue kinds carousel, how it works, for venue owners); sign-in at #/sign-in with AuthCard photo layout; dashboard shell restyled (sky band, glass pill navigation, milky glass cards; theme in src/index.css)

## Remaining
Admin (apps/admin/src/pages):
- [x] Auth (done in Phase 2), venue profile, showtime scheduling, futsal slot setup, movie management
- [x] Bulk seat editing (done), bookings list (done), revenue dashboard (done: totals and 6-month trend), refund policy settings (done in venue profile)
- [x] Ticket scan screen for venue staff (calls POST /tickets/scan)
- [x] Super-admin: venue approvals, revenue and payouts, subscriptions, payment mismatches, users, support tickets
Mobile (apps/mobile/app):
- [x] Auth, home, movie list/detail, real-time seat map, futsal slot picker
- [x] Booking flow with refund-policy consent, payment (mock now; real providers in Phase 4), QR ticket screen, my bookings, notifications
- [x] i18n (en done, language choice in Profile; dz text waits on a native speaker), push deep links (live once FCM/APNs credentials are on EAS and a new dev build is installed)
- [x] Offline cache for recent venues; calm retry UI on poor network
- [x] Maestro flows: login, book seat, book futsal slot, view QR (written; first run needs a device build and a seeded API)
- [ ] Onboard one cinema and one futsal court (Thimphu or Phuentsholing) (developer: real venues sign up in the app, super admin approves)
- apps/mobile/src/ui/SkyHeader.tsx, src/ui/theme.ts, src/ui/index.tsx (AuthShell, BrandPill, SectionTitle) -> mobile restyle to the sky/glass look; photos in apps/mobile/assets/img (credits in CREDITS.md)
- apps/mobile/src/lib/deviceStore.ts (+ .web.ts) -> SecureStore wrapper with an in-memory web stand-in so the app runs in a browser preview (expo start --web); never localStorage

## Gotchas
- New native modules (expo-notifications, AsyncStorage, expo-linear-gradient, expo-font) need a new development build; the app loads them with a guarded require so older dev clients run with push and offline cache off instead of crashing.
- The repo has no Prettier config: do not run prettier with defaults (it rewraps to 80 columns); keep the existing ~160-column style.
- Movie edits rewrite title, synopsis and poster on that film's showtimes that have not started; started or past showtimes keep what customers booked.
- apps/mobile/.expo/types/router.d.ts is generated (gitignored) by expo start: when new routes fail typechecking with "not assignable to RelativePathString", delete it or run expo start once.
- expo-router 58 custom tab bars get {state, descriptors, emitter, navigateToTab, insets}, not navigation: use emitter.emit tabPress then navigateToTab(route.key).
- Mobile QR codes use the pure-JS qrcode package drawn as merged View runs: react-native-svg would need a new dev client build.
- Dzongkha strings: dz.json stays empty (English fallback) until a native speaker translates; do not machine-translate.
- Use the generated API client from packages/shared, not hand-written fetches.
- Stop sockets/polling when leaving the booking screen (the scan page camera stops on leave the same way).
- Venue staff currently scan with the venue admin account; separate staff accounts are a Phase 3 follow-up.
- Keep strings in i18n files from the first screen.
- Admin times are entered and shown in the venue time zone (lib/time.ts), never the browser's; prices are typed in Nu and sent in chhertum (lib/money.ts).
- Admin navigation is hash based (no router dependency yet): add a page to PAGES in apps/admin/src/App.tsx; switch to a router only when pages need nested or parameterised URLs.
- Mobile web preview: run expo start --web without CI=1 (CI mode turns off file watching and serves the first bundle forever). Bundled images need an explicit width and height style on web (class names are ignored for local assets), and ImageBackground needs imageStyle 100% x 100%.
- NativeWind darkMode must stay 'class': with 'media' the web runtime throws when the colour scheme is set.
