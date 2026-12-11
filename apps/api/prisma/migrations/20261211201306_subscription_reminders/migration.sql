-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "past_due_notified_at" TIMESTAMPTZ(3),
ADD COLUMN     "reminder_sent_at" TIMESTAMPTZ(3);
