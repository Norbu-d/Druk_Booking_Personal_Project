/*
  Warnings:

  - Added the required column `amount` to the `subscriptions` table without a default value. This is not possible if the table is not empty.
  - Added the required column `paid_at` to the `subscriptions` table without a default value. This is not possible if the table is not empty.
  - Added the required column `recorded_by_id` to the `subscriptions` table without a default value. This is not possible if the table is not empty.
  - Added the required column `reference` to the `subscriptions` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "amount" INTEGER NOT NULL,
ADD COLUMN     "currency" CHAR(3) NOT NULL DEFAULT 'BTN',
ADD COLUMN     "paid_at" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "recorded_by_id" UUID NOT NULL,
ADD COLUMN     "reference" VARCHAR(120) NOT NULL;

-- AlterTable
ALTER TABLE "venues" ADD COLUMN     "subscription_fee" INTEGER NOT NULL DEFAULT 20000;

-- Paid periods of a venue never overlap (voided records do not count; btree_gist is enabled by booking_engine).
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_venue_period_no_overlap"
  EXCLUDE USING gist ("venue_id" WITH =, tstzrange("current_period_start", "current_period_end", '[)') WITH &&)
  WHERE ("status" <> 'CANCELLED');
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_period_chk" CHECK ("current_period_end" > "current_period_start");
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_amount_chk" CHECK ("amount" >= 0);
ALTER TABLE "venues" ADD CONSTRAINT "venues_subscription_fee_chk" CHECK ("subscription_fee" >= 0);
