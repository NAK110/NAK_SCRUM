-- CreateEnum
CREATE TYPE "work_item_type" AS ENUM ('epic', 'story', 'bug', 'task');

-- CreateEnum
CREATE TYPE "history_event_kind" AS ENUM ('created', 'title_changed', 'description_changed', 'acceptance_criteria_changed');

-- CreateTable
CREATE TABLE "work_item" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "type" "work_item_type" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "created_by_id" INTEGER NOT NULL,
    "backlog_rank" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "work_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acceptance_criterion" (
    "id" SERIAL NOT NULL,
    "work_item_id" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,

    CONSTRAINT "acceptance_criterion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "history_event" (
    "id" SERIAL NOT NULL,
    "work_item_id" INTEGER NOT NULL,
    "actor_id" INTEGER NOT NULL,
    "kind" "history_event_kind" NOT NULL,
    "old_value" JSONB,
    "new_value" JSONB,
    "occurred_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "history_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "work_item_project_id_backlog_rank_idx" ON "work_item"("project_id", "backlog_rank");

-- CreateIndex
CREATE UNIQUE INDEX "work_item_project_id_number_key" ON "work_item"("project_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "acceptance_criterion_work_item_id_position_key" ON "acceptance_criterion"("work_item_id", "position");

-- CreateIndex
CREATE INDEX "history_event_work_item_id_idx" ON "history_event"("work_item_id");

-- AddForeignKey
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acceptance_criterion" ADD CONSTRAINT "acceptance_criterion_work_item_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "history_event" ADD CONSTRAINT "history_event_work_item_id_fkey" FOREIGN KEY ("work_item_id") REFERENCES "work_item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "history_event" ADD CONSTRAINT "history_event_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- * A Story's history is a record of what happened, so no one can change or remove a row once it is written.
CREATE FUNCTION "refuse_history_change"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'history_event rows cannot be changed or removed';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "history_event_is_append_only"
  BEFORE UPDATE OR DELETE ON "history_event"
  FOR EACH ROW EXECUTE FUNCTION "refuse_history_change"();
