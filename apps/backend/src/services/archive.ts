import type { WorkItem } from "@nak/shared";
import type { Repositories } from "../repositories";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { createWorkItemAccess } from "./work-item-access";
import { canArchive, roleIn } from "./work-item-views";

export type ArchiveServices = {
  archiveWorkItem(actor: Actor, key: string, now: Date): Promise<Result<WorkItem>>;
};

export function createArchiveServices(repositories: Repositories): ArchiveServices {
  const { projects, workItems, transaction } = repositories;
  const { findByKey, reload } = createWorkItemAccess(repositories);

  return {
    archiveWorkItem: (actor, key, now) =>
      transaction(async (tx) => {
        const row = await findByKey(tx, key);
        if (!row) return refuse("NotFound");

        const project = await projects.findRowById(tx, row.project.id);
        const role = project ? roleIn(project, actor) : undefined;
        if (!role) return refuse("NotProjectMember");
        if (!canArchive(role, { type: row.type, archivedAt: null })) {
          return refuse(row.type === "task" ? "NotScrumMaster" : "NotProductOwnerOrScrumMaster");
        }
        if (row.archivedAt) return refuse("ItemArchived");
        if (row.type === "epic" && row.epicStories.length > 0) return refuse("EpicHasStories");
        // * A Task is in the Sprint of its Story, so it can't be archived on its own while the Story is in one.
        if (row.sprint || row.story?.sprint) return refuse("ItemInSprint");

        const ids = row.type === "story" ? [row.id, ...row.tasks.map((task) => task.id)] : [row.id];
        const archivedIds = await workItems.archive(tx, ids, now);
        await workItems.addHistory(
          tx,
          archivedIds.map((workItemId) => ({
            workItemId,
            actorId: actor.id,
            kind: "archived" as const,
            oldValue: null,
            newValue: null,
            occurredAt: now,
          })),
        );
        const archived = await reload<WorkItem>(tx, row.id, role, actor);
        return archived.ok ? ok(archived.value) : archived;
      }),
  };
}
