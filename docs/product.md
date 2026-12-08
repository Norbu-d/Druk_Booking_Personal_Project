# Product flows

## Roles
USER (mobile), VENUE_ADMIN (web, own venue only, pays Nu 200/month), SUPER_ADMIN (developer).

## Seat and slot states
Green available, yellow locked by someone paying, grey booked. Lock = 10 minutes (Redis TTL). Extended 5 minutes if the payment provider is down (retry every 30 s). Offline user: lock keeps counting on the server; on reconnect the app re-checks. Loser of a race sees "just taken", is returned to selection, is never charged.

## Real-time strategy
Cinema and seated events: Socket.io seat map (sub-second). Sports slots and general-admission events: TanStack Query polling every 10 s. Stop socket/polling when the screen closes.

## Events lifecycle (job every 15 min, BullMQ repeatable)
SCHEDULED (hidden) -> ACTIVE when now >= event_date - notify_days_before (appears in feed, push "tickets open") -> ENDED after event_date (hidden, record kept). Admin never toggles manually. General admission uses a counter with DB CHECK; seated reuses the seat map.

## Venue registration and approval
Owner submits name, type, location, contacts, photos, business license, personal ID -> status pending -> super admin notified -> reviews documents -> approve (email with credentials, subscription prompt) or reject (email with reason). After approval the venue configures hours, slots/seats, pricing, refund policy and goes live. A new live venue triggers a city push and a 7-day "new" badge.

## Reviews
Only users with a completed booking, one review per booking, window 7 days after the booking date. Venue admins can reply, not edit or delete. Super admin can delete abusive reviews. Higher ratings rank higher on the homepage.

## Notifications
Types: booking confirmed (immediate), reminder (1 h before), cancelled, new venue, event tickets open, deals, system. User-controlled per type, rich (image) and deep-linked. Expo Push, queued and retried 3 times, then dead-lettered.

## Refunds
Each venue defines its own policy (e.g. full >24 h, 50% >2 h, none after). Shown and accepted before booking. Super admin only for unresolved disputes.

## QR tickets
Signed token (booking/ticket id, nonce, key id), single use. Scan marks used atomically (UPDATE ... WHERE used_at IS NULL).
