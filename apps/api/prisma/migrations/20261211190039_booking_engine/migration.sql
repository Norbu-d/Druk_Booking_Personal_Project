-- Phase 3 booking engine: resources (halls, courts), schedules.resource_id, bookings.expires_at.
-- schedules is empty in every environment when this runs, so resource_id can be NOT NULL without a default.
-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "expires_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "schedules" ADD COLUMN     "resource_id" UUID NOT NULL;

-- CreateTable
CREATE TABLE "resources" (
    "id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "seat_layout" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "resources_venue_id_idx" ON "resources"("venue_id");

-- CreateIndex
CREATE INDEX "bookings_booking_status_expires_at_idx" ON "bookings"("booking_status", "expires_at");

-- CreateIndex
CREATE INDEX "schedules_resource_id_start_time_idx" ON "schedules"("resource_id", "start_time");

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written DB rules (docs/data-model.md "DB-level rules"); Prisma cannot express these.

-- One live resource name per venue (soft-deleted names can be reused).
CREATE UNIQUE INDEX "resources_venue_name_active_key" ON "resources" ("venue_id", lower("name")) WHERE "deleted_at" IS NULL;

-- Schedules on one resource never overlap (a hall shows one film at a time, a court has one booking per slot).
-- Cancelled or deleted schedules free their time. Half-open ranges: 06:00-07:00 and 07:00-08:00 do not overlap.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_resource_no_overlap"
  EXCLUDE USING gist ("resource_id" WITH =, tstzrange("start_time", "end_time", '[)') WITH &&)
  WHERE ("status" <> 'CANCELLED' AND "deleted_at" IS NULL);

-- A pending booking always has a lock window, so the expiry sweep can always release it.
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_pending_expiry_chk" CHECK ("booking_status" <> 'PENDING' OR "expires_at" IS NOT NULL);
