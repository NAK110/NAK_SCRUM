import type { WorkItem } from "@nak/shared";
import type { ProjectRow, Repositories, Tx, WorkItemRow } from "../repositories";
import { sprintOf } from "./assignments";
import { canSetBlocked } from "./blocked-rules";
import { createNotifier, holderOf } from "./notifier";
import type { Actor } from "./person";
import { refuse, type Result } from "./result";
import { createWorkItemAccess } from "./work-item-access";
import { roleIn } from "./work-item-views";

export type BlockedServices = {
  markBlocked(actor: Actor, key: string, reason: string, now: Date): Promise<Result<WorkItem>>;
  removeBlocked(actor: Actor, key: string, now: Date): Promise<Result<WorkItem>>;
};

export const maxBlockedReasonLength = 1000;

type Checked = { row: WorkItemRow; role: NonNullable<ReturnType<typeof roleIn>>; project: ProjectRow };

export function createBlockedServices(repositories: Repositories): BlockedServices {
  const { projects, workItems, blocked, transaction } = repositories;
  const { findByKey, reload } = createWorkItemAccess(repositories);
  const { notify } = createNotifier(repositories);

  // * The Project lock makes setting the mark wait for a move, for Acceptance, and for the Sprint closing. The row is read again once the lock is held, so every check sees the item as it is now.
  async function lockAndCheck(tx: Tx, actor: Actor, key: string): Promise<Result<Checked>> {
    const found = await findByKey(tx, key);
    if (!found) return refuse("NotFound");
    const project = await projects.findRowById(tx, found.project.id);
    const role = project ? roleIn(project, actor) : undefined;
    if (!project || !role) return refuse("NotProjectMember");

    await workItems.lockProject(tx, found.project.id);
    const row = await workItems.findById(tx, found.id);
    if (!row) return refuse("NotFound");
    if (row.archivedAt) return refuse("ItemArchived");
    if (row.type === "epic" || sprintOf(row)?.state !== "active") return refuse("ItemNotInActiveSprint");
    if (!canSetBlocked(role, actor.id, row)) return refuse("NotAssigneeOrScrumMaster");
    return { ok: true, value: { row, role, project } };
  }

  return {
    markBlocked: (actor, key, reason, now) =>
      transaction(async (tx) => {
        const checked = await lockAndCheck(tx, actor, key);
        if (!checked.ok) return checked;
        const { row, role, project } = checked.value;

        const trimmed = reason.trim();
        if (trimmed === "" || trimmed.length > maxBlockedReasonLength) return refuse("BlockedReasonRequired");
        if (row.status === "done") return refuse("ItemAlreadyDone");
        if (row.blockedReason !== null) return refuse("ItemAlreadyBlocked");

        await blocked.save(tx, row.id, trimmed, now);
        const during = sprintOf(row)!;
        await workItems.addHistory(tx, [
          {
            workItemId: row.id,
            actorId: actor.id,
            kind: "blocked",
            oldValue: null,
            newValue: { reason: trimmed, sprint: { id: during.id, name: during.name } },
            occurredAt: now,
            sprintId: during.id,
          },
        ]);
        const scrumMasterId = holderOf(project, "scrum_master");
        if (scrumMasterId !== undefined) {
          await notify(tx, actor.id, [{ recipientId: scrumMasterId, kind: "blocked", workItemId: row.id }], now);
        }
        return reload(tx, row.id, role, actor);
      }),

    removeBlocked: (actor, key, now) =>
      transaction(async (tx) => {
        const checked = await lockAndCheck(tx, actor, key);
        if (!checked.ok) return checked;
        const { row, role } = checked.value;
        if (row.blockedReason === null) return reload(tx, row.id, role, actor);

        await blocked.save(tx, row.id, null, now);
        const during = sprintOf(row)!;
        await workItems.addHistory(tx, [
          {
            workItemId: row.id,
            actorId: actor.id,
            kind: "unblocked",
            oldValue: { reason: row.blockedReason, sprint: { id: during.id, name: during.name } },
            newValue: null,
            occurredAt: now,
            sprintId: during.id,
          },
        ]);
        return reload(tx, row.id, role, actor);
      }),
  };
}
