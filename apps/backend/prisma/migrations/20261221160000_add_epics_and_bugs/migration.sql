-- CreateEnum
CREATE TYPE "bug_priority" AS ENUM ('critical', 'high', 'medium', 'low');

-- AlterEnum
ALTER TYPE "history_event_kind" ADD VALUE 'epic_changed';
ALTER TYPE "history_event_kind" ADD VALUE 'steps_to_reproduce_changed';
ALTER TYPE "history_event_kind" ADD VALUE 'priority_changed';

-- AlterTable
ALTER TABLE "work_item" ADD COLUMN "steps_to_reproduce" TEXT,
ADD COLUMN "priority" "bug_priority",
ADD COLUMN "epic_id" INTEGER;

-- AddForeignKey
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_epic_id_fkey" FOREIGN KEY ("epic_id") REFERENCES "work_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "work_item_epic_id_idx" ON "work_item"("epic_id");

-- * The database refuses fields that don't fit the type: only a Story has an Epic, only a Bug has steps and a Priority, and an Epic has no place in the Backlog.
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_epic_only_on_story" CHECK ("epic_id" IS NULL OR "type" = 'story');
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_bug_fields_only_on_bug" CHECK (("steps_to_reproduce" IS NULL AND "priority" IS NULL) OR "type" = 'bug');
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_no_backlog_rank_on_epic" CHECK ("backlog_rank" IS NULL OR "type" <> 'epic');
