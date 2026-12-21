import type { Repositories, Tx } from "../repositories";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { createWorkItemAccess } from "./work-item-access";
import { rankAt, roleIn } from "./work-item-views";

function orderWith(movedId: number, afterId: number | null, currentIds: number[]): number[] {
  if (afterId === movedId) return currentIds;
  const others = currentIds.filter((id) => id !== movedId);
  const insertAt = afterId === null ? 0 : others.indexOf(afterId) + 1;
  return [...others.slice(0, insertAt), movedId, ...others.slice(insertAt)];
}

// * Callers hold the Project lock. The Backlog is renumbered from 1, so the moved item takes the place just after `afterId`, or the top when `afterId` is null.
export async function placeInBacklog(
  workItems: Repositories["workItems"],
  tx: Tx,
  projectId: number,
  movedId: number,
  afterId: number | null,
): Promise<void> {
  const ranked = await workItems.listRanks(tx, projectId);
  const ordered = orderWith(movedId, afterId, ranked.map((item) => item.id));
  const current = new Map(ranked.map((item) => [item.id, item.backlogRank]));
  for (const [index, id] of ordered.entries()) {
    const rank = rankAt(index + 1);
    if (current.get(id) !== rank) await workItems.saveRank(tx, id, rank);
  }
}

export type BacklogRankingServices = {
  rankBacklogItem(actor: Actor, key: string, afterKey: string | null): Promise<Result<Record<string, never>>>;
};

export function createBacklogRankingServices(repositories: Repositories): BacklogRankingServices {
  const { projects, workItems, transaction } = repositories;
  const { findByKey } = createWorkItemAccess(repositories);

  const isRankable = (row: { type: string }) => row.type === "story" || row.type === "bug";

  return {
    rankBacklogItem: (actor, key, afterKey) =>
      transaction(async (tx) => {
        const row = await findByKey(tx, key);
        if (!row) return refuse("NotFound");

        const project = await projects.findRowById(tx, row.project.id);
        const role = project ? roleIn(project, actor) : undefined;
        if (!role) return refuse("NotProjectMember");
        if (role !== "product_owner") return refuse("NotProductOwner");
        if (!isRankable(row)) return refuse("NotFound");
        if (row.archivedAt) return refuse("ItemArchived");
        if (row.sprintId !== null) return refuse("ItemInSprint");

        const after = afterKey === null ? null : await findByKey(tx, afterKey);
        if (afterKey !== null && (!after || after.project.id !== row.project.id || !isRankable(after) || after.archivedAt || after.sprintId !== null)) {
          return refuse("NotFound");
        }

        await workItems.lockProject(tx, row.project.id);
        await placeInBacklog(workItems, tx, row.project.id, row.id, after?.id ?? null);
        return ok({});
      }),
  };
}
