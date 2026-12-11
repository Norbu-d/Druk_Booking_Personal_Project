-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "refund_policy" JSONB;

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "refund_amount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "refunded_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "venues" ADD COLUMN     "refund_policy" JSONB;

-- A refund never exceeds the payment; done-at only for a decided refund.
ALTER TABLE "payments" ADD CONSTRAINT "payments_refund_amount_chk" CHECK ("refund_amount" >= 0 AND "refund_amount" <= "amount");
ALTER TABLE "payments" ADD CONSTRAINT "payments_refunded_at_chk" CHECK ("refunded_at" IS NULL OR "refund_amount" > 0);
-- The reconcile job looks for decided but unsent refunds.
CREATE INDEX "payments_refund_pending_idx" ON "payments" ("created_at") WHERE "refund_amount" > 0 AND "refunded_at" IS NULL;
