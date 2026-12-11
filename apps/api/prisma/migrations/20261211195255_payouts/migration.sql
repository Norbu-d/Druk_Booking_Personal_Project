-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('PENDING', 'PAID');

-- CreateTable
CREATE TABLE "payouts" (
    "id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "period_start" TIMESTAMPTZ(3) NOT NULL,
    "period_end" TIMESTAMPTZ(3) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "gross" INTEGER NOT NULL,
    "refunds" INTEGER NOT NULL,
    "platform_fee" INTEGER NOT NULL,
    "net_amount" INTEGER NOT NULL,
    "payment_count" INTEGER NOT NULL,
    "status" "PayoutStatus" NOT NULL DEFAULT 'PENDING',
    "reference" VARCHAR(120),
    "paid_at" TIMESTAMPTZ(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payouts_venue_id_period_start_idx" ON "payouts"("venue_id", "period_start");

-- CreateIndex
CREATE INDEX "payouts_status_created_at_idx" ON "payouts"("status", "created_at");

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One statement per venue, currency and time: periods never overlap (btree_gist is enabled by booking_engine).
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_venue_period_no_overlap"
  EXCLUDE USING gist ("venue_id" WITH =, "currency" WITH =, tstzrange("period_start", "period_end", '[)') WITH &&);
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_period_chk" CHECK ("period_end" > "period_start");
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_amounts_chk"
  CHECK ("gross" >= 0 AND "refunds" >= 0 AND "net_amount" = "gross" - "refunds" - "platform_fee");
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_paid_chk" CHECK (("status" = 'PAID') = ("paid_at" IS NOT NULL));
