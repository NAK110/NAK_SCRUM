-- CreateEnum
CREATE TYPE "membership_role" AS ENUM ('product_owner', 'scrum_master', 'team_member');

-- CreateTable
CREATE TABLE "project" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "sprint_length_days" INTEGER NOT NULL DEFAULT 14,
    "next_item_number" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership" (
    "id" SERIAL NOT NULL,
    "project_id" INTEGER NOT NULL,
    "person_id" INTEGER NOT NULL,
    "role" "membership_role" NOT NULL,
    "removed_at" TIMESTAMP(3),

    CONSTRAINT "membership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "project_key_key" ON "project"("key");

-- CreateIndex
CREATE INDEX "membership_person_id_idx" ON "membership"("person_id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_project_id_person_id_key" ON "membership"("project_id", "person_id");

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- * A Project has at most one current Product Owner and one current Scrum Master, even when two Administrators act at once.
CREATE UNIQUE INDEX "membership_one_leader_per_role"
  ON "membership" ("project_id", "role")
  WHERE "removed_at" IS NULL AND "role" IN ('product_owner', 'scrum_master');

ALTER TABLE "project" ADD CONSTRAINT "project_sprint_length_days_positive" CHECK ("sprint_length_days" > 0);
