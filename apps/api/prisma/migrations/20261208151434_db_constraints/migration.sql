-- Hand-written DB rules Prisma cannot express (docs/data-model.md "DB-level rules").
-- The database is the final guard: these hold even if application code has a bug.

-- Users: one live account per email (case-insensitive) and per phone; soft-deleted rows do not block re-registration.
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase_chk" CHECK ("email" = lower("email"));
CREATE UNIQUE INDEX "users_email_active_key" ON "users" ("email") WHERE "deleted_at" IS NULL;
CREATE UNIQUE INDEX "users_phone_active_key" ON "users" ("phone") WHERE "deleted_at" IS NULL AND "phone" IS NOT NULL;

-- Venues
ALTER TABLE "venues" ADD CONSTRAINT "venues_commission_rate_bps_chk" CHECK ("commission_rate_bps" BETWEEN 0 AND 10000);
ALTER TABLE "venues" ADD CONSTRAINT "venues_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "venues" ADD CONSTRAINT "venues_country_chk" CHECK ("country" ~ '^[A-Z]{2}$');
ALTER TABLE "venue_documents" ADD CONSTRAINT "venue_documents_size_chk" CHECK ("size_bytes" > 0);

-- Schedules: valid time window, capacity never negative or above total.
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_time_window_chk" CHECK ("end_time" > "start_time");
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_capacity_chk"
  CHECK ("total_capacity" >= 0 AND "available_count" >= 0 AND "available_count" <= "total_capacity");
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_base_price_chk" CHECK ("base_price" >= 0);
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');

-- Events: general admission sells with an atomic UPDATE; this CHECK makes overselling impossible.
ALTER TABLE "events" ADD CONSTRAINT "events_tickets_chk"
  CHECK ("total_tickets" >= 0 AND "tickets_sold" >= 0 AND "tickets_sold" <= "total_tickets");
ALTER TABLE "events" ADD CONSTRAINT "events_price_chk" CHECK ("price_per_ticket" >= 0);
ALTER TABLE "events" ADD CONSTRAINT "events_notify_days_chk" CHECK ("notify_days_before" >= 0);
ALTER TABLE "events" ADD CONSTRAINT "events_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');

-- Seats
ALTER TABLE "seats" ADD CONSTRAINT "seats_price_chk" CHECK ("price" >= 0);

-- Bookings: exactly one target, positive quantity, money split adds up.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_single_target_chk" CHECK (num_nonnulls("schedule_id", "event_id") = 1);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_quantity_chk" CHECK ("quantity" > 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_amounts_chk"
  CHECK ("total_amount" >= 0 AND "platform_fee" >= 0 AND "venue_amount" >= 0
         AND "platform_fee" + "venue_amount" = "total_amount");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');

-- One live booking per seat: the final guard behind the Redis lock (two confirms can never both succeed).
CREATE UNIQUE INDEX "booking_seats_seat_active_key" ON "booking_seats" ("seat_id") WHERE "is_active";
ALTER TABLE "booking_seats" ADD CONSTRAINT "booking_seats_price_chk" CHECK ("price" >= 0);

-- Payments
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_chk" CHECK ("amount" >= 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_currency_chk" CHECK ("currency" ~ '^[A-Z]{3}$');

-- Reviews
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_rating_chk" CHECK ("rating" BETWEEN 1 AND 5);

-- Notes:
-- * Sports-slot overlap (exclusion constraint on tstzrange) arrives with the slot model in Phase 3.
