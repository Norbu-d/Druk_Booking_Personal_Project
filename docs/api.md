# API (prefix /api/v1, documented via Swagger from NestJS decorators)
Docs: Swagger UI at /api/docs outside production. Contract: packages/shared/openapi.json; typed client: @druk/shared/api (regenerate with pnpm api:generate).

## Conventions
- Errors: {statusCode, message, errorCode, requestId}. 400 validation, 401 unauthenticated, 403 wrong role/tenant, 409 conflict (SEAT_LOCKED), 429 rate limited.
- Lists: cursor pagination (?cursor=&limit=), default 20, max 100.
- Idempotency-Key header required on POST /bookings, /bookings/:id/confirm, /payments/initiate.
- Rate limits: 100 req/min per user general; auth endpoints much stricter (e.g. 5 login attempts/min per IP+email).
- ids for ownership come from the JWT, never body/params.

## Endpoints
- Auth: POST register, login, logout, refresh, verify-email, forgot-password, reset-password
- Admin web session: POST auth/web/login, auth/web/refresh, auth/web/logout. Tokens only in httpOnly cookies (never in the body); unsafe requests with the cookie need the X-CSRF-Token header equal to the CSRF cookie (403 CSRF_INVALID). Bearer requests need no CSRF.
- Users: GET/PATCH/DELETE /users/me; GET /users/me/bookings; POST /users/me/push-token (new)
- Notifications: GET /users/me/notifications (?unreadOnly=, cursor), /users/me/notifications/unread-count; PATCH /users/me/notifications/read ({ids} or {all:true}); GET/PATCH /users/me/notification-preferences
- Venues: POST /venues (USER registers a draft); GET /venues (?type=&city=, approved only), /venues/:id, /venues/:id/schedules; PATCH /venues/:id (own VENUE_ADMIN or SUPER_ADMIN: contact details)
- My venue (owner, found by JWT user): GET/PATCH/DELETE /venues/mine; POST /venues/mine/submit; POST /venues/mine/documents/upload-url, /venues/mine/documents; DELETE /venues/mine/documents/:documentId
- Schedules: POST /schedules; GET /schedules/:id, /schedules/:id/seats; PATCH/DELETE /schedules/:id
- Events: POST /events; GET /events (ACTIVE only, cursor); GET/PATCH /events/:id; DELETE /events/:id (soft cancel)
- Bookings: POST /bookings; POST /bookings/:id/confirm, /cancel; GET /bookings/:id, /bookings/:id/qr
- Tickets (new): POST /tickets/scan (venue staff; verifies signature, marks used atomically)
- Payments: POST /payments/initiate, /payments/verify, /payments/webhook; GET /payments/:id
- Reviews (new): POST /reviews; GET /venues/:id/reviews; POST /reviews/:id/reply (venue admin)
- Support (new): POST /support/tickets; GET /support/tickets/:id
- Super admin: GET /admin/venues (?status=, default the PENDING review queue), /admin/venues/:id, /admin/venues/:id/documents/:documentId/url; PATCH /admin/venues/:id/approve, /reject, /suspend, /reinstate; GET /admin/bookings, /revenue, /users; PATCH /admin/users/:id/ban; POST /admin/featured
- Venue admin: GET /venue-admin/dashboard, /bookings, /revenue; POST /venue-admin/schedules; PATCH /venue-admin/seats/bulk
- Ops: GET /health (200, no auth, no secrets)
