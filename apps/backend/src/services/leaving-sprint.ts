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

// * Only an item in an active Sprint can be marked or unmarked Blocked, so a mark that leaves with the item could never be removed. The reason belonged to the old Sprint, so the mark is removed and the Scrum Master's action is recorded as an `unblocked` event.
export async function removeBlockedMark(
  repositories: Pick<Repositories, "blocked" | "workItems">,
  tx: Tx,
  row: Pick<WorkItemRow, "id" | "blockedReason">,
  sprint: { id: number; name: string },
  actorId: number,
  now: Date,
): Promise<void> {
  if (row.blockedReason === null) return;
  await repositories.blocked.save(tx, row.id, null, now);
  await repositories.workItems.addHistory(tx, [
    { workItemId: row.id, actorId, kind: "unblocked", oldValue: { reason: row.blockedReason, sprint }, newValue: null, occurredAt: now },
  ]);
}
