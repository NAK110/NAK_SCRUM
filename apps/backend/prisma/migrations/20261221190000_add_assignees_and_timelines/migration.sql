-- AlterEnum
ALTER TYPE "history_event_kind" ADD VALUE 'assignee_changed';
ALTER TYPE "history_event_kind" ADD VALUE 'timeline_changed';

-- AlterTable
ALTER TABLE "work_item" ADD COLUMN "assignee_id" INTEGER,
ADD COLUMN "start_date" DATE,
ADD COLUMN "due_date" DATE;

-- CreateIndex
CREATE INDEX "work_item_assignee_id_idx" ON "work_item"("assignee_id");

-- AddForeignKey
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- * The database refuses an Assignee or Timeline on an Epic, a Timeline with only one date, and a Timeline whose start date is after its due date.
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_no_assignee_on_epic" CHECK ("assignee_id" IS NULL OR "type" <> 'epic');
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_no_timeline_on_epic" CHECK ("start_date" IS NULL OR "type" <> 'epic');
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_timeline_has_both_dates" CHECK (("start_date" IS NULL) = ("due_date" IS NULL));
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_timeline_in_order" CHECK ("start_date" <= "due_date");
