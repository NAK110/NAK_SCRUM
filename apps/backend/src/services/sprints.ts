import type { AssignmentPiece, IncompleteItem, Sprint, SprintContent, Sprints, Timeline } from "@nak/shared";
import { UniqueViolation, type ProjectRow, type Repositories, type SprintRecord, type SprintRow, type Tx } from "../repositories";
import { createAdministratorAccess } from "./access";
import { isActiveTeamMember } from "./assignments";
import { placeInBacklog } from "./backlog-ranking";
import { moveOnFromReview, removeBlockedMark } from "./leaving-sprint";
import { createNotifier } from "./notifier";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { endDateFor } from "./sprint-dates";
import { clearTimelines, fitsWithin } from "./timelines";
import { createWorkItemAccess } from "./work-item-access";
import { isScrumMaster, keyOf, readinessOf, roleIn } from "./work-item-views";

// * Adding to an active Sprint is a Scope Change, so it carries the Assignee and Timeline and the time it happened. A planned Sprint ignores the Assignee and Timeline.
export type ScopeChangeInput = { now: Date; assigneeId?: number; timeline?: Timeline };

export type SprintServices = {
  createSprint(actor: Actor, projectId: number, content: SprintContent): Promise<Result<Sprint>>;
  editSprint(actor: Actor, sprintId: number, content: SprintContent): Promise<Result<Sprint>>;
  listSprints(actor: Actor, projectId: number): Promise<Result<Sprints>>;
  addToSprint(actor: Actor, sprintId: number, key: string, change: ScopeChangeInput): Promise<Result<Sprint>>;
  removeFromSprint(actor: Actor, sprintId: number, key: string, now: Date): Promise<Result<Sprint>>;
  startSprint(actor: Actor, sprintId: number, now: Date): Promise<Result<Sprint>>;
};

// * Starting rechecks what planning guaranteed earlier. A Timeline outside the Sprint's dates, or an Assignee who has since left the team, counts as missing.
function incompleteItemsOf(row: SprintRow, project: ProjectRow): IncompleteItem[] {
  return row.workItems.flatMap((item) => {
    const missing: IncompleteItem["missing"] = [];
    if (!item.assignee || !isActiveTeamMember(project, item.assignee.id)) missing.push("assignee");
    if (!item.timeline || !fitsWithin(item.timeline, row)) missing.push("timeline");
    return missing.length > 0 ? [{ key: keyOf(item), title: item.title, missing }] : [];
  });
}

function closingOf(row: SprintRow): Sprint["closing"] {
  if (row.state !== "closed" || !row.closedAt) return null;
  const closed = row.results.flatMap((result) =>
    result.workItem.type === "story" || result.workItem.type === "bug"
      ? [
          {
            key: keyOf(result.workItem),
            title: result.workItem.title,
            type: result.workItem.type,
            statusAtClose: result.statusAtClose,
            storyPoints: result.storyPoints,
            assignee: result.assignee,
            destination: result.destination,
            destinationSprint: result.destinationSprint,
          },
        ]
      : [],
  );
  const finished = closed.filter((item) => item.statusAtClose === "done");
  return {
    closedAt: row.closedAt.toISOString(),
    acceptedStoryPoints: finished.reduce((total, item) => total + (item.storyPoints ?? 0), 0),
    finished,
    unfinished: closed.filter((item) => item.statusAtClose !== "done"),
  };
}

export function toSprint(row: SprintRow): Sprint {
  const items = row.workItems.flatMap((item) =>
    item.type === "story" || item.type === "bug"
      ? [
          {
            key: keyOf(item),
            title: item.title,
            type: item.type,
            status: item.status,
            storyPoints: item.storyPoints,
            assignee: item.assignee,
            timeline: item.timeline,
            tasks: item.tasks.map((task) => ({
              key: keyOf({ number: task.number, project: item.project }),
              title: task.title,
              status: task.status,
              assignee: task.assignee,
              timeline: task.timeline,
            })),
          },
        ]
      : [],
  );
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    goal: row.goal,
    startDate: row.startDate,
    endDate: row.endDate,
    state: row.state,
    totalStoryPoints: items.reduce((total, item) => total + (item.storyPoints ?? 0), 0),
    items,
    closing: closingOf(row),
  };
}

export function createSprintServices(repositories: Repositories): SprintServices {
  const { projects, sprints, workItems, transaction } = repositories;
  const { isAdministrator } = createAdministratorAccess(repositories);
  const { findByKey } = createWorkItemAccess(repositories);
  const { notify } = createNotifier(repositories);

  async function reload(tx: Tx, id: number): Promise<Result<Sprint>> {
    const row = await sprints.findRowById(tx, id);
    return row ? ok(toSprint(row)) : refuse("NotFound");
  }

  async function asScrumMaster(tx: Tx, actor: Actor, projectId: number): Promise<Result<ProjectRow>> {
    const project = await projects.findRowById(tx, projectId);
    if (!project) return refuse("NotFound");
    const role = roleIn(project, actor);
    if (!role) return refuse("NotProjectMember");
    return isScrumMaster(role) ? ok(project) : refuse("NotScrumMaster");
  }

  // * Items move in and out of a Sprint only while it is planned. Changes to an active Sprint are Scope Changes and have their own rules.
  // ! The Project lock is taken before the state is read. Otherwise a request that was waiting on a start would act on a Sprint it saw as planned.
  async function plannedSprintOf(tx: Tx, actor: Actor, sprintId: number): Promise<Result<{ sprintId: number; project: ProjectRow }>> {
    const found = await sprints.findRecordById(tx, sprintId);
    if (!found) return refuse("NotFound");
    const project = await asScrumMaster(tx, actor, found.projectId);
    if (!project.ok) return project;
    await workItems.lockProject(tx, found.projectId);
    const sprint = await sprints.findRecordById(tx, sprintId);
    if (sprint?.state !== "planned") return refuse(sprint ? "SprintNotPlanned" : "NotFound");
    return ok({ sprintId, project: project.value });
  }

  // * Planned and active Sprints take items in and out. Only an active Sprint's changes are Scope Changes.
  // ! The Project lock is taken before the state is read, for the same reason as above.
  async function openSprintOf(tx: Tx, actor: Actor, sprintId: number): Promise<Result<{ sprint: SprintRecord; project: ProjectRow }>> {
    const found = await sprints.findRecordById(tx, sprintId);
    if (!found) return refuse("NotFound");
    const project = await asScrumMaster(tx, actor, found.projectId);
    if (!project.ok) return project;
    await workItems.lockProject(tx, found.projectId);
    const sprint = await sprints.findRecordById(tx, sprintId);
    if (!sprint) return refuse("NotFound");
    return sprint.state === "closed" ? refuse("SprintClosed") : ok({ sprint, project: project.value });
  }

  return {
    createSprint: (actor, projectId, content) =>
      transaction(async (tx) => {
        const project = await asScrumMaster(tx, actor, projectId);
        if (!project.ok) return project;

        const id = await sprints.create(tx, {
          projectId,
          name: content.name,
          goal: content.goal,
          startDate: content.startDate,
          endDate: endDateFor(content.startDate, project.value.sprintLengthDays),
        });
        return reload(tx, id);
      }),

    editSprint: (actor, sprintId, content) =>
      transaction(async (tx) => {
        const planned = await plannedSprintOf(tx, actor, sprintId);
        if (!planned.ok) return planned;

        const endDate = endDateFor(content.startDate, planned.value.project.sprintLengthDays);
        const current = await sprints.findRowById(tx, sprintId);
        const conflicts = (current?.workItems ?? [])
          .filter((item) => item.timeline && !fitsWithin(item.timeline, { startDate: content.startDate, endDate }))
          .map(keyOf);
        if (conflicts.length > 0) return refuse("SprintDatesExcludeTimelines", { conflicts });

        await sprints.update(tx, sprintId, { name: content.name, goal: content.goal, startDate: content.startDate, endDate });
        return reload(tx, sprintId);
      }),

    listSprints: (actor, projectId) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const role = roleIn(project, actor);
        if (!role && !(await isAdministrator(tx, actor))) return refuse("NotProjectMember");

        const rows = await sprints.listRowsByProject(tx, projectId);
        return ok({ canPlan: isScrumMaster(role), sprints: rows.map(toSprint) });
      }),

    addToSprint: (actor, sprintId, key, change) =>
      transaction(async (tx) => {
        const open = await openSprintOf(tx, actor, sprintId);
        if (!open.ok) return open;

        const { sprint, project } = open.value;
        const row = await findByKey(tx, key);
        if (!row || row.project.id !== project.id) return refuse("NotFound");
        if (row.type !== "story" && row.type !== "bug") return refuse("OnlyStoriesAndBugsInSprints");
        if (row.archivedAt) return refuse("ItemArchived");

        if (sprint.state === "planned") {
          if (row.sprint && row.sprint.state !== "planned") return refuse("SprintNotPlanned");
          const missing = readinessOf(row);
          if (missing.length > 0) return refuse("ItemNotReady", { missing });

          // * Dates inside the old Sprint mean nothing in the new one, so a move clears them the way leaving does.
          const changesSprint = row.sprintId !== null && row.sprintId !== sprintId;
          await workItems.saveSprint(tx, row.id, sprintId);
          if (changesSprint) await clearTimelines(workItems, tx, row, actor.id, change.now, sprintId);
          return reload(tx, sprintId);
        }

        if (row.sprintId !== null) return refuse("ItemInSprint");
        const missing = readinessOf(row);
        if (missing.length > 0) return refuse("ItemNotReady", { missing });

        const { now } = change;
        const lacking: AssignmentPiece[] = [];
        if (change.assigneeId === undefined) lacking.push("assignee");
        if (change.timeline === undefined) lacking.push("timeline");
        if (change.assigneeId === undefined || change.timeline === undefined) {
          return refuse("AssignmentRequired", { incomplete: [{ key: keyOf(row), title: row.title, missing: lacking }] });
        }
        const { assigneeId, timeline } = change;
        if (!isActiveTeamMember(project, assigneeId)) return refuse("AssigneeNotTeamMember");
        if (timeline.startDate > timeline.dueDate) return refuse("TimelineOutOfOrder");
        if (!fitsWithin(timeline, sprint)) return refuse("TimelineOutsideSprint");

        await workItems.saveSprint(tx, row.id, sprintId);
        await workItems.saveAssignee(tx, row.id, assigneeId);
        await workItems.saveTimeline(tx, row.id, timeline);
        const assignee = project.memberships.find((member) => member.personId === assigneeId)!;
        await workItems.addHistory(tx, [
          ...(row.assignee?.id === assigneeId
            ? []
            : [{ workItemId: row.id, actorId: actor.id, kind: "assignee_changed" as const, oldValue: row.assignee, newValue: { id: assigneeId, name: assignee.person.name }, occurredAt: now, sprintId }]),
          { workItemId: row.id, actorId: actor.id, kind: "timeline_changed", oldValue: row.timeline, newValue: timeline, occurredAt: now, sprintId },
          {
            workItemId: row.id,
            actorId: actor.id,
            kind: "scope_added",
            oldValue: null,
            newValue: { sprintName: sprint.name, storyPoints: row.storyPoints },
            occurredAt: now,
            sprintId,
          },
        ]);
        if (row.assignee?.id !== assigneeId) await notify(tx, actor.id, [{ recipientId: assigneeId, kind: "assigned", workItemId: row.id }], now);
        return reload(tx, sprintId);
      }),

    removeFromSprint: (actor, sprintId, key, now) =>
      transaction(async (tx) => {
        const open = await openSprintOf(tx, actor, sprintId);
        if (!open.ok) return open;

        const { sprint, project } = open.value;
        const row = await findByKey(tx, key);
        if (!row || row.project.id !== project.id) return refuse("NotFound");
        if (row.sprintId !== sprintId) return refuse("ItemNotInSprint");
        if (sprint.state === "active" && row.status === "done") return refuse("ItemDone");

        await workItems.saveSprint(tx, row.id, null);
        await clearTimelines(workItems, tx, row, actor.id, now);
        await placeInBacklog(workItems, tx, project.id, row.id, null);
        if (sprint.state === "active") {
          const leaving = { id: sprint.id, name: sprint.name };
          await moveOnFromReview(repositories, tx, row, leaving, actor.id, now);
          await removeBlockedMark(repositories, tx, row, leaving, actor.id, now);
          await workItems.addHistory(tx, [
            {
              workItemId: row.id,
              actorId: actor.id,
              kind: "scope_removed",
              oldValue: { sprintName: sprint.name, storyPoints: row.storyPoints },
              newValue: null,
              occurredAt: now,
              sprintId,
            },
          ]);
        }
        return reload(tx, sprintId);
      }),

    startSprint: async (actor, sprintId, now) => {
      try {
        return await transaction(async (tx) => {
          const planned = await plannedSprintOf(tx, actor, sprintId);
          if (!planned.ok) return planned;
          if (await sprints.hasActive(tx, planned.value.project.id)) return refuse("AnotherSprintActive");

          const row = await sprints.findRowById(tx, sprintId);
          const incomplete = row ? incompleteItemsOf(row, planned.value.project) : [];
          if (incomplete.length > 0) return refuse("SprintItemsIncomplete", { incomplete });

          await sprints.start(tx, sprintId, now);
          return reload(tx, sprintId);
        });
      } catch (error) {
        // * The database allows one active Sprint per Project, so a second start that got past the check above still fails here.
        if (error instanceof UniqueViolation) return refuse("AnotherSprintActive");
        throw error;
      }
    },
  };
}
