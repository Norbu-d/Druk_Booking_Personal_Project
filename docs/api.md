# API (prefix /api/v1, documented via Swagger from NestJS decorators)
Docs: Swagger UI at /api/docs outside production. Contract: packages/shared/openapi.json; typed client: @druk/shared/api (regenerate with pnpm api:generate).

## Conventions
- Errors: {statusCode, message, errorCode, requestId}. 400 validation, 401 unauthenticated, 403 wrong role/tenant, 409 conflict (SEAT_LOCKED), 429 rate limited.
- Lists: cursor pagination (?cursor=&limit=), default 20, max 100.
- Idempotency-Key header (8-128 chars) required on POST /bookings, /bookings/:id/cancel, /payments/initiate. Same key + same request replays the stored answer (Idempotent-Replayed: true); same key + other request 422 IDEMPOTENCY_KEY_REUSED; still running 409; failures are not stored (retry with the same key). Kept 24 h per user and endpoint.
- Rate limits: 100 req/min per user general; auth endpoints much stricter (e.g. 5 login attempts/min per IP+email).
- ids for ownership come from the JWT, never body/params.

## Endpoints
- Auth: POST register, login, logout, refresh, verify-email, forgot-password, reset-password
- Admin web session: POST auth/web/login, auth/web/refresh, auth/web/logout. Tokens only in httpOnly cookies (never in the body); unsafe requests with the cookie need the X-CSRF-Token header equal to the CSRF cookie (403 CSRF_INVALID). Bearer requests need no CSRF.
- Users: GET/PATCH/DELETE /users/me; GET /users/me/bookings; POST /users/me/push-token (new)
- Notifications: GET /users/me/notifications (?unreadOnly=, cursor), /users/me/notifications/unread-count; PATCH /users/me/notifications/read ({ids} or {all:true}); GET/PATCH /users/me/notification-preferences
- Venues: POST /venues (USER registers a draft); GET /venues (?type=&city=, approved only), /venues/:id, /venues/:id/schedules; PATCH /venues/:id (own VENUE_ADMIN or SUPER_ADMIN: contact details, refundPolicy for new bookings); venues expose their effective refundPolicy
- My venue (owner, found by JWT user): GET/PATCH/DELETE /venues/mine; POST /venues/mine/submit; POST /venues/mine/documents/upload-url, /venues/mine/documents; DELETE /venues/mine/documents/:documentId
- Halls and courts (venue admin of that venue or super admin): GET/POST /venues/:venueId/resources; PATCH/DELETE /venues/:venueId/resources/:resourceId. seatLayout rows for halls, null for courts (booked whole)
- Schedules: GET /venues/:venueId/schedules (public, ?from=&to=&resourceId=, by start time, 31-day window); GET /schedules/:id (public, live seat map AVAILABLE/LOCKED/BOOKED); POST /venues/:venueId/schedules (one showtime), /venues/:venueId/schedules/slots (court slots for a date range, venue timezone, all or nothing), /venues/:venueId/schedules/:scheduleId/cancel (before its end; holds end, paid bookings refunded in full, customers notified)
- Events: POST /events; GET /events (ACTIVE only, cursor); GET/PATCH /events/:id; DELETE /events/:id (soft cancel)
- Bookings: POST /bookings (hold 10 min, 409 SEAT_LOCKED = just taken); POST /bookings/:id/cancel (hold: just ends; paid: before the start and unscanned, refund per the booking policy snapshot, refundAmount/refundPending on the booking); a booking is confirmed only by its payment (qrToken appears then); GET /bookings/:id; GET /users/me/bookings (?status=, newest first)
- Tickets: POST /tickets/scan (VENUE_ADMIN of the ticket venue; signature, then used-once conditional update; 404 TICKET_INVALID, 409 TICKET_ALREADY_USED / TICKET_NOT_VALID_NOW)
- Venue money: GET /venues/:venueId/revenue (?from=&to=), GET /venues/:venueId/payouts (?status=), GET /venues/:venueId/subscription (state, paidUntil, monthlyFee, last 12 records) for its own VENUE_ADMIN or SUPER_ADMIN
- Venue bookings: GET /venues/:venueId/bookings (?scheduleId=&status=, cursor, newest first; confirmed, completed and cancelled by default) for its own VENUE_ADMIN or SUPER_ADMIN. Shows the customer name only: no phone, email or QR token
- Payments: POST /payments/initiate ({bookingId, method}; returns nextAction: redirect | mock | none; 503 PAYMENT_PROVIDER_UNAVAILABLE extends the hold once by 5 min); GET /payments/:id; POST /payments/:id/verify (asks the provider); POST /payments/:id/mock-complete (MOCK_PAYMENTS only); POST /payments/webhooks/:provider (public, signed raw body, duplicates acknowledged)
- Reviews (new): POST /reviews; GET /venues/:id/reviews; POST /reviews/:id/reply (venue admin)
- Support (new): POST /support/tickets; GET /support/tickets/:id
- Super admin: GET /admin/venues (?status=, default the PENDING review queue), /admin/venues/:id, /admin/venues/:id/documents/:documentId/url; PATCH /admin/venues/:id/approve, /reject, /suspend, /reinstate; GET /admin/bookings, /users; GET /admin/revenue (?from=&to=, at most 366 days: totals per currency and per venue; sales by paid time, refunds by sent time, fee net of the refunded share); GET /admin/payouts (?venueId=&status=), POST /admin/payouts ({venueId, currency=BTN, periodStart, periodEnd}: an ended period of at most 31 days, frozen statement, 409 PAYOUT_OVERLAP), PATCH /admin/payouts/:id/paid ({reference}, once: 409 PAYOUT_ALREADY_PAID); GET /admin/subscriptions (?state=ACTIVE|PAST_DUE|NONE, approved venues), GET /admin/venues/:id/subscription, POST /admin/venues/:id/subscription/payments ({months 1-12, reference, amount?, periodStart?}: starts at the last paid end or now, 409 SUBSCRIPTION_OVERLAP), PATCH /admin/subscriptions/:id/void ({reason}); GET /admin/payments/mismatches (payments a provider reported with another amount or currency, never confirmed; super admins also get one SYSTEM notification per payment); PATCH /admin/users/:id/ban; POST /admin/featured
- Venue admin: GET /venue-admin/dashboard, /bookings, /revenue; POST /venue-admin/schedules; PATCH /venue-admin/seats/bulk
- Ops: GET /health (200, no auth, no secrets)
