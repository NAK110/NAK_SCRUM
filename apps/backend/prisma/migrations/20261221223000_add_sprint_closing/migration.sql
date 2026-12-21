-- CreateEnum
CREATE TYPE "sprint_destination" AS ENUM ('none', 'sprint', 'backlog');

-- AlterEnum
ALTER TYPE "history_event_kind" ADD VALUE 'carried_over';

-- CreateTable
CREATE TABLE "sprint_result" (
    "sprint_id" INTEGER NOT NULL,
    "work_item_id" INTEGER NOT NULL,
    "status_at_close" "work_item_status" NOT NULL,
    "story_points" INTEGER,
    "assignee_id" INTEGER,
    "destination" "sprint_destination" NOT NULL,
    "destination_sprint_id" INTEGER,

    CONSTRAINT "sprint_result_pkey" PRIMARY KEY ("sprint_id","work_item_id")
);

-- CreateIndex
CREATE INDEX "sprint_result_work_item_id_idx" ON "sprint_result"("work_item_id");

-- AddForeignKey
ALTER TABLE "sprint_result" ADD CONSTRAINT "sprint_result_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_result" ADD CONSTRAINT "sprint_result_work_item_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_result" ADD CONSTRAINT "sprint_result_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sprint_result" ADD CONSTRAINT "sprint_result_destination_sprint_id_fkey" FOREIGN KEY ("destination_sprint_id") REFERENCES "sprint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- * A Done item stays in the Sprint it was accepted in. Only an unfinished item has a destination, and only a destination of type sprint names a Sprint.
ALTER TABLE "sprint_result" ADD CONSTRAINT "sprint_result_destination_matches_status" CHECK (("destination" = 'none') = ("status_at_close" = 'done'));
ALTER TABLE "sprint_result" ADD CONSTRAINT "sprint_result_destination_sprint_matches_destination" CHECK (("destination" = 'sprint') = ("destination_sprint_id" IS NOT NULL));
