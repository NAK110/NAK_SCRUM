-- CreateEnum
CREATE TYPE "sprint_state" AS ENUM ('planned', 'active', 'closed');

-- CreateTable
CREATE TABLE "sprint" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "state" "sprint_state" NOT NULL DEFAULT 'planned',
    "started_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "sprint_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "work_item" ADD COLUMN "sprint_id" INTEGER;

-- CreateIndex
CREATE INDEX "sprint_project_id_idx" ON "sprint"("project_id");

-- CreateIndex
CREATE INDEX "work_item_sprint_id_idx" ON "work_item"("sprint_id");

-- AddForeignKey
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- * The database refuses a Sprint that ends before it starts, a second active Sprint in one Project, and a Sprint on anything but a Story or Bug. A Task takes the Sprint of its Story.
ALTER TABLE "sprint" ADD CONSTRAINT "sprint_dates_in_order" CHECK ("start_date" <= "end_date");
CREATE UNIQUE INDEX "sprint_one_active_per_project" ON "sprint"("project_id") WHERE "state" = 'active';
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_sprint_only_on_story_or_bug" CHECK ("sprint_id" IS NULL OR "type" IN ('story', 'bug'));
