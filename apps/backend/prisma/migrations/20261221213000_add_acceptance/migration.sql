-- AlterTable
ALTER TABLE "work_item" ADD COLUMN     "accepted_at" TIMESTAMP(3),
ADD COLUMN     "accepted_by_id" INTEGER;

-- AddForeignKey
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_accepted_by_id_fkey" FOREIGN KEY ("accepted_by_id") REFERENCES "person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- * The database refuses an acceptance with only one of its two parts.
ALTER TABLE "work_item" ADD CONSTRAINT "work_item_acceptance_has_both_parts" CHECK (("accepted_at" IS NULL) = ("accepted_by_id" IS NULL));
