-- Venue registration: draft (submitted_at null) vs submitted for review.
ALTER TABLE "venues" ADD COLUMN "submitted_at" TIMESTAMPTZ(3);
