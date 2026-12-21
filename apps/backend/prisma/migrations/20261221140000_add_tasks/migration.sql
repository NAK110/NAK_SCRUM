-- CreateEnum
CREATE TYPE "work_item_status" AS ENUM ('to_do', 'in_progress', 'in_review', 'done');

-- AlterTable
ALTER TABLE "work_item" ADD COLUMN "status" "work_item_status" NOT NULL DEFAULT 'to_do',
ADD COLUMN "story_id" INTEGER;

-- CreateIndex
CREATE INDEX "work_item_story_id_idx" ON "work_item"("story_id");

-- AddForeignKey
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "work_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- * A Task always has a Story, and nothing else has one. The services check that the Story is a Story of the same Project, because a check can't read another row.
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_task_has_story" CHECK (("type" = 'task') = ("story_id" IS NOT NULL));
