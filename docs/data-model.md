# Data model (PostgreSQL via Prisma)
All ids UUID. All tables: created_at, updated_at. Soft delete (deleted_at) on users, venues, schedules, events, bookings, reviews.

## Core tables (from original plan)
- users: full_name, email (unique), phone (unique), password_hash, role (USER|VENUE_ADMIN|SUPER_ADMIN), is_verified, avatar_url, suspended_at (set by a super admin: no sign-in or refresh)
- venues: admin_user_id, venue_type (cinema|football|futsal|basketball|archery|event|hotel), name, description, location, city, phone, email, cover_image_url, status (pending|approved|suspended), commission_rate (default 8%), subscription_status
- venue_settings: venue_id, setting_key, setting_value (key/value, e.g. slot_duration, has_vip_seats)
- schedules: venue_id, movie_id (optional film), title (movie/event/court), description, poster_url, start_time, end_time, total_capacity, available_count, base_price, status (upcoming|active|completed|cancelled)
- events: venue_id, title, description, location_text, event_date, notify_days_before, ticket_type (general_admission|seated), total_tickets, tickets_sold, price_per_ticket, status (scheduled|active|ended|cancelled)
- seats: schedule_id, identifier (A1 or 6:00-7:00), seat_type (standard|vip|premium), price, status (available|booked|blocked: the venue took it out of sale)
- bookings: user_id, venue_id, schedule_id, total_amount, platform_fee (8%), venue_amount (92%), payment_status, booking_status, qr_token, cancelled_at
- booking_seats: booking_id, seat_id, price
- payments: booking_id, user_id, amount, currency, method (mbob|bnb|pay2go|stripe|cash), transaction_ref (unique), status (pending|success|failed|refunded), paid_at
- subscriptions: venue_id, status (active|past_due|cancelled), current_period_start, current_period_end
- notifications: user_id, title, body, type (booking_confirmed|reminder|cancellation|promotion|new_venue|event_tickets_open), is_read, data (JSONB)
- reviews: user_id, venue_id, booking_id, rating 1-5, comment

## Tables missing from the original plan (add in Phase 2/3/4)
- refresh_tokens: user_id, token_hash, expires_at, revoked_at, replaced_by (rotation + reuse detection)
- push_tokens: user_id, expo_token, platform, last_seen_at (needed for push)
- movies: venue_id, title, synopsis, poster_url (https link), runtime_minutes (1-600), rating, language, archived_at
- idempotency_keys: key, user_id, endpoint, request_hash, response_snapshot, expires_at
- webhook_events: provider, event_id (unique), payload, processed_at (idempotency + replay)
- audit_logs: actor_id, action, target_type, target_id, metadata, created_at (approve/suspend/ban/refund)
- support_tickets: user_id, booking_id, payment_id, status, subject, body, assigned_to
- support_ticket_messages: ticket_id (cascade), author_id, from_support, body, created_at (the reply thread)
- notification_preferences: user_id, type, enabled
- venues additions: country, timezone (IANA), currency; payments/bookings carry currency
- venues review: status pending|approved|rejected|suspended, submitted_at (null = draft), rejection_reason, approved_at, commission_rate_bps
- venue_documents: venue_id, kind (business_license|owner_id|photo), s3_key (random, unique), content_type (sniffed), size_bytes
- resources: venue_id, name (unique per venue among live rows), seat_layout JSONB (hall rows; null = booked whole), soft delete
- schedules additions: resource_id (required); bookings additions: expires_at (hold end, required while PENDING), refund_policy (snapshot at hold time)
- venues: refund_policy JSONB (null = default rules); payments: refund_amount (decided refund), refunded_at (sent to the provider)
- payments additions: mismatch_amount, mismatch_currency, mismatch_at (what the provider reported when it differs; set once, all three or none)
- payouts: venue_id, period_start, period_end, currency, gross, refunds, platform_fee, net_amount, payment_count, status (pending|paid), reference, paid_at, created_by_id (frozen venue statement per period; revenue itself is computed from payments)
- subscriptions additions: amount, currency, reference, paid_at, recorded_by_id (one row = one paid period; status ACTIVE or CANCELLED = voided); venues: subscription_fee (monthly, minor units, default 20000 = Nu 200); subscriptions: reminder_sent_at, past_due_notified_at (each reminder once per period)

## DB-level rules (hand-written SQL in migrations)
- Unique active booking per seat: unique(seat_id) on booking_seats where booking is confirmed/pending.
- Schedules: exclusion constraint on (resource_id, tstzrange(start_time, end_time, [) )) for non-cancelled, non-deleted rows (needs btree_gist).
- Bookings: CHECK booking_status <> PENDING or expires_at is set.
- Events: CHECK (tickets_sold <= total_tickets); sell with an atomic UPDATE, never read-then-write.
- Payments: unique(transaction_ref); webhook_events unique(provider, event_id); CHECK 0 <= refund_amount <= amount, refunded_at only with a refund; partial index on unsent refunds.
- Payouts: exclusion constraint on (venue_id, currency, tstzrange(period_start, period_end, [) )); CHECK period_end > period_start, net_amount = gross - refunds - platform_fee, paid_at set exactly when PAID.
- Subscriptions: exclusion constraint on (venue_id, tstzrange(current_period_start, current_period_end, [) )) where status <> CANCELLED; CHECK end > start, amount >= 0; venues CHECK subscription_fee >= 0.
- Indexes on every foreign key and on (venue_id, start_time), (user_id, created_at), (status, event_date).
- Money columns are integers (minor units).
