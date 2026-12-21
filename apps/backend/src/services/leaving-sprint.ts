import type { Repositories, Tx, WorkItemRow } from "../repositories";

// * An item in In Review can be accepted only inside an active Sprint, so one that leaves its Sprint unfinished would wait for the Product Owner with nowhere to be accepted. It goes back to In Progress and keeps the rest of its Status rules.
export async function moveOnFromReview(
  repositories: Pick<Repositories, "board" | "workItems">,
  tx: Tx,
  row: Pick<WorkItemRow, "id" | "status">,
  sprint: { id: number; name: string },
  actorId: number,
  now: Date,
): Promise<void> {
  if (row.status !== "in_review") return;
  await repositories.board.saveStatus(tx, row.id, "in_progress");
  await repositories.workItems.addHistory(tx, [
    {
      workItemId: row.id,
      actorId,
      kind: "status_changed",
      oldValue: { status: "in_review", sprint },
      newValue: { status: "in_progress", sprint },
      occurredAt: now,
    },
  ]);
}
