import type { OrphanedWork, OrphanReason } from "@nak/shared";
import type { Repositories } from "../repositories";
import { isActiveTeamMember } from "./assignments";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { isScrumMaster, keyOf, roleIn } from "./work-item-views";

export type OrphanedWorkServices = {
  listOrphanedWork(actor: Actor, projectId: number): Promise<Result<OrphanedWork>>;
};

export function createOrphanedWorkServices({ projects, workItems, transaction }: Repositories): OrphanedWorkServices {
  return {
    // * An Assignee counts as gone when the assignment rule would no longer accept them: deactivated, removed from the Project, or moved to another role.
    listOrphanedWork: (actor, projectId) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const role = roleIn(project, actor);
        if (!role) return refuse("NotProjectMember");
        if (!isScrumMaster(role)) return refuse("NotScrumMaster");

        const assigned = await workItems.listOpenAssigned(tx, projectId);
        const items = assigned.flatMap((row) => {
          const sprint = row.sprint ?? row.story?.sprint ?? null;
          if (sprint?.state === "closed" || isActiveTeamMember(project, row.assignee.id)) return [];
          const reason: OrphanReason = row.assignee.deactivatedAt ? "deactivated" : "removed";
          return [
            {
              key: keyOf(row),
              title: row.title,
              type: row.type,
              status: row.status,
              assignee: { id: row.assignee.id, name: row.assignee.name },
              reason,
              sprint: sprint && { id: sprint.id, name: sprint.name },
            },
          ];
        });
        return ok({ items });
      }),
  };
}
