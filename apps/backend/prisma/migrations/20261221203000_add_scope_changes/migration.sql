-- AlterEnum
ALTER TYPE "history_event_kind" ADD VALUE 'scope_added';
ALTER TYPE "history_event_kind" ADD VALUE 'scope_removed';

-- AlterTable
ALTER TABLE "history_event" ADD COLUMN "sprint_id" INTEGER;

-- CreateIndex
CREATE INDEX "history_event_sprint_id_idx" ON "history_event"("sprint_id");

-- AddForeignKey
ALTER TABLE "history_event" ADD CONSTRAINT "history_event_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
