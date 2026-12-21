-- AlterEnum
ALTER TYPE "history_event_kind" ADD VALUE 'archived';

-- AlterTable
ALTER TABLE "work_item" ADD COLUMN "archived_at" TIMESTAMP(3);
