-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "mismatch_amount" INTEGER,
ADD COLUMN     "mismatch_at" TIMESTAMPTZ(3),
ADD COLUMN     "mismatch_currency" CHAR(3);

-- CreateIndex
CREATE INDEX "payments_mismatch_at_idx" ON "payments"("mismatch_at");

-- The three mismatch fields are set together or not at all.
ALTER TABLE "payments" ADD CONSTRAINT "payments_mismatch_chk"
  CHECK (("mismatch_at" IS NULL) = ("mismatch_amount" IS NULL) AND ("mismatch_at" IS NULL) = ("mismatch_currency" IS NULL));
