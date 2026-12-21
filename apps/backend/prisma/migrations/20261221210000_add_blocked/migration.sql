-- AlterEnum
ALTER TYPE "history_event_kind" ADD VALUE 'blocked';
ALTER TYPE "history_event_kind" ADD VALUE 'unblocked';

-- AlterTable
ALTER TABLE "work_item" ADD COLUMN "blocked_reason" TEXT,
ADD COLUMN "blocked_at" TIMESTAMP(3);
