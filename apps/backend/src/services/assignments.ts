import type { WorkItem } from "@nak/shared";
import type { ProjectRow, Repositories, SprintWindow, WorkItemRow } from "../repositories";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { createWorkItemAccess } from "./work-item-access";
import { roleIn } from "./work-item-views";

export type AssignmentServices = {
  assignWorkItem(actor: Actor, key: string, assigneeId: number, now: Date): Promise<Result<WorkItem>>;
};

// * A Task has no Sprint of its own. It takes the Sprint of its Story.
export const sprintOf = (row: Pick<WorkItemRow, "sprint" | "story">): SprintWindow | null =>
  row.story ? row.story.sprint : row.sprint;

const isActiveTeamMember = (project: ProjectRow, personId: number) =>
  project.memberships.some(
    (member) => member.personId === personId && member.role === "team_member" && member.person.deactivatedAt === null,
  );

export function createAssignmentServices(repositories: Repositories): AssignmentServices {
  const { projects, workItems, transaction } = repositories;
  const { findByKey, reload } = createWorkItemAccess(repositories);

  return {
    assignWorkItem: (actor, key, assigneeId, now) =>
      transaction(async (tx) => {
        const row = await findByKey(tx, key);
        if (!row) return refuse("NotFound");

        const project = await projects.findRowById(tx, row.project.id);
        const role = project ? roleIn(project, actor) : undefined;
        if (!project || !role) return refuse("NotProjectMember");
        if (role !== "scrum_master") return refuse("NotScrumMaster");
        if (row.type === "epic") return refuse("EpicsHaveNoAssignee");
        if (row.archivedAt) return refuse("ItemArchived");
        if (sprintOf(row)?.state === "closed") return refuse("SprintClosed");
        if (!isActiveTeamMember(project, assigneeId)) return refuse("AssigneeNotTeamMember");
        if (row.assignee?.id === assigneeId) return reload(tx, row.id, role, actor);

        await workItems.saveAssignee(tx, row.id, assigneeId);
        const assignee = project.memberships.find((member) => member.personId === assigneeId)!;
        await workItems.addHistory(tx, [
          {
            workItemId: row.id,
            actorId: actor.id,
            kind: "assignee_changed",
            oldValue: row.assignee,
            newValue: { id: assigneeId, name: assignee.person.name },
            occurredAt: now,
          },
        ]);
        return reload(tx, row.id, role, actor);
      }),
  };
}
