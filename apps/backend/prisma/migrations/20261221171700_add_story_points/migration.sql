-- AlterEnum
ALTER TYPE "history_event_kind" ADD VALUE 'story_points_changed';

-- AlterTable
ALTER TABLE "work_item" ADD COLUMN "story_points" INTEGER;

-- * The database refuses a Story Points value outside the agreed scale, and Story Points on anything but a Story or Bug.
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_story_points_allowed" CHECK ("story_points" IS NULL OR "story_points" IN (1, 2, 3, 5, 8, 13));
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_story_points_only_on_story_or_bug" CHECK ("story_points" IS NULL OR "type" IN ('story', 'bug'));
