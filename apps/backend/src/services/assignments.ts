import type { Timeline, WorkItem } from "@nak/shared";
import type { ProjectRow, Repositories, SprintWindow, WorkItemRow } from "../repositories";
import type { Actor } from "./person";
import { refuse, type Result } from "./result";
import { createNotifier } from "./notifier";
import { createWorkItemAccess } from "./work-item-access";
import { asSpan, fitsWithin } from "./timelines";
import { roleIn } from "./work-item-views";

export type AssignmentServices = {
  assignWorkItem(actor: Actor, key: string, assigneeId: number, now: Date): Promise<Result<WorkItem>>;
  setTimeline(actor: Actor, key: string, timeline: Timeline, now: Date): Promise<Result<WorkItem>>;
};

// * A Task has no Sprint of its own. It takes the Sprint of its Story.
export const sprintOf = (row: Pick<WorkItemRow, "sprint" | "story">): SprintWindow | null =>
  row.story ? row.story.sprint : row.sprint;

export const isActiveTeamMember = (project: ProjectRow, personId: number) =>
  project.memberships.some(
    (member) => member.personId === personId && member.role === "team_member" && member.person.deactivatedAt === null,
  );

export function createAssignmentServices(repositories: Repositories): AssignmentServices {
  const { projects, workItems, transaction } = repositories;
  const { findByKey, reload } = createWorkItemAccess(repositories);
  const { notify } = createNotifier(repositories);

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
            sprintId: sprintOf(row)?.id,
          },
        ]);
        await notify(tx, actor.id, [{ recipientId: assigneeId, kind: "assigned", workItemId: row.id }], now);
        return reload(tx, row.id, role, actor);
      }),

    setTimeline: (actor, key, timeline, now) =>
      transaction(async (tx) => {
        const found = await findByKey(tx, key);
        if (!found) return refuse("NotFound");

        const project = await projects.findRowById(tx, found.project.id);
        const role = project ? roleIn(project, actor) : undefined;
        if (!role) return refuse("NotProjectMember");
        if (role !== "scrum_master") return refuse("NotScrumMaster");

        // * The Project lock makes this wait for starting the Sprint and for changing its dates, and the row is read again once the lock is held.
        await workItems.lockProject(tx, found.project.id);
        const row = await workItems.findById(tx, found.id);
        if (!row) return refuse("NotFound");
        if (row.archivedAt) return refuse("ItemArchived");

        const sprint = sprintOf(row);
        if (!sprint) return refuse("ItemHasNoSprint");
        if (sprint.state === "closed") return refuse("SprintClosed");
        if (timeline.startDate > timeline.dueDate) return refuse("TimelineOutOfOrder");

        if (row.story) {
          if (!row.story.timeline) return refuse("StoryHasNoTimeline");
          if (!fitsWithin(timeline, asSpan(row.story.timeline))) return refuse("TimelineOutsideStory");
        } else {
          if (!fitsWithin(timeline, sprint)) return refuse("TimelineOutsideSprint");
          const conflicts = row.tasks
            .filter((task) => !task.archivedAt && task.timeline && !fitsWithin(task.timeline, { startDate: timeline.startDate, endDate: timeline.dueDate }))
            .map((task) => `${row.project.key}-${task.number}`);
          if (conflicts.length > 0) return refuse("TimelineExcludesTasks", { conflicts });
        }

        const unchanged = row.timeline?.startDate === timeline.startDate && row.timeline.dueDate === timeline.dueDate;
        if (unchanged) return reload(tx, row.id, role, actor);

        await workItems.saveTimeline(tx, row.id, timeline);
        await workItems.addHistory(tx, [
          { workItemId: row.id, actorId: actor.id, kind: "timeline_changed", oldValue: row.timeline, newValue: timeline, occurredAt: now, sprintId: sprint.id },
        ]);
        return reload(tx, row.id, role, actor);
      }),
  };
}
