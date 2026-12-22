-- CreateEnum
CREATE TYPE "retrospective_heading" AS ENUM ('went_well', 'didnt_go_well', 'actions');

-- CreateTable
CREATE TABLE "retrospective_entry" (
    "id" SERIAL NOT NULL,
    "sprint_id" INTEGER NOT NULL,
    "heading" "retrospective_heading" NOT NULL,
    "text" TEXT NOT NULL,
    "author_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "edited_at" TIMESTAMP(3),

    CONSTRAINT "retrospective_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "retrospective_entry_sprint_id_idx" ON "retrospective_entry"("sprint_id");

-- AddForeignKey
ALTER TABLE "retrospective_entry" ADD CONSTRAINT "retrospective_entry_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "sprint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retrospective_entry" ADD CONSTRAINT "retrospective_entry_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
