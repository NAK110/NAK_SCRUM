import type { Sprint, SprintContent, Sprints } from "@nak/shared";
import type { ProjectRow, Repositories, SprintRow, Tx } from "../repositories";
import { createAdministratorAccess } from "./access";
import { placeInBacklog } from "./backlog-ranking";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { endDateFor } from "./sprint-dates";
import { clearTimelines } from "./timelines";
import { createWorkItemAccess } from "./work-item-access";
import { keyOf, readinessOf, roleIn } from "./work-item-views";

export type SprintServices = {
  createSprint(actor: Actor, projectId: number, content: SprintContent): Promise<Result<Sprint>>;
  editSprint(actor: Actor, sprintId: number, content: SprintContent): Promise<Result<Sprint>>;
  listSprints(actor: Actor, projectId: number): Promise<Result<Sprints>>;
  addToSprint(actor: Actor, sprintId: number, key: string): Promise<Result<Sprint>>;
  removeFromSprint(actor: Actor, sprintId: number, key: string, now: Date): Promise<Result<Sprint>>;
};

function toSprint(row: SprintRow): Sprint {
  const items = row.workItems.flatMap((item) =>
    item.type === "story" || item.type === "bug"
      ? [
          {
            key: keyOf(item),
            title: item.title,
            type: item.type,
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
  };
}

export function createSprintServices(repositories: Repositories): SprintServices {
  const { projects, sprints, workItems, transaction } = repositories;
  const { isAdministrator } = createAdministratorAccess(repositories);
  const { findByKey } = createWorkItemAccess(repositories);

  async function reload(tx: Tx, id: number): Promise<Result<Sprint>> {
    const row = await sprints.findRowById(tx, id);
    return row ? ok(toSprint(row)) : refuse("NotFound");
  }

  async function asScrumMaster(tx: Tx, actor: Actor, projectId: number): Promise<Result<ProjectRow>> {
    const project = await projects.findRowById(tx, projectId);
    if (!project) return refuse("NotFound");
    const role = roleIn(project, actor);
    if (!role) return refuse("NotProjectMember");
    return role === "scrum_master" ? ok(project) : refuse("NotScrumMaster");
  }

  // * Items move in and out of a Sprint only while it is planned. Changes to an active Sprint are Scope Changes and have their own rules.
  async function plannedSprintOf(tx: Tx, actor: Actor, sprintId: number): Promise<Result<{ sprintId: number; project: ProjectRow }>> {
    const sprint = await sprints.findRecordById(tx, sprintId);
    if (!sprint) return refuse("NotFound");
    const project = await asScrumMaster(tx, actor, sprint.projectId);
    if (!project.ok) return project;
    if (sprint.state !== "planned") return refuse("SprintNotPlanned");
    return ok({ sprintId, project: project.value });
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

        await sprints.update(tx, sprintId, {
          name: content.name,
          goal: content.goal,
          startDate: content.startDate,
          endDate: endDateFor(content.startDate, planned.value.project.sprintLengthDays),
        });
        return reload(tx, sprintId);
      }),

    listSprints: (actor, projectId) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const role = roleIn(project, actor);
        if (!role && !(await isAdministrator(tx, actor))) return refuse("NotProjectMember");

        const rows = await sprints.listRowsByProject(tx, projectId);
        return ok({ canPlan: role === "scrum_master", sprints: rows.map(toSprint) });
      }),

    addToSprint: (actor, sprintId, key) =>
      transaction(async (tx) => {
        const planned = await plannedSprintOf(tx, actor, sprintId);
        if (!planned.ok) return planned;

        // * The Project lock makes a move into a Sprint wait for any other move or ranking in the same Backlog.
        const projectId = planned.value.project.id;
        await workItems.lockProject(tx, projectId);
        const row = await findByKey(tx, key);
        if (!row || row.project.id !== projectId) return refuse("NotFound");
        if (row.type !== "story" && row.type !== "bug") return refuse("OnlyStoriesAndBugsInSprints");
        if (row.archivedAt) return refuse("ItemArchived");
        if (row.sprint && row.sprint.state !== "planned") return refuse("SprintNotPlanned");

        const missing = readinessOf(row);
        if (missing.length > 0) return refuse("ItemNotReady", { missing });

        await workItems.saveSprint(tx, row.id, sprintId);
        return reload(tx, sprintId);
      }),

    removeFromSprint: (actor, sprintId, key, now) =>
      transaction(async (tx) => {
        const planned = await plannedSprintOf(tx, actor, sprintId);
        if (!planned.ok) return planned;

        const projectId = planned.value.project.id;
        await workItems.lockProject(tx, projectId);
        const row = await findByKey(tx, key);
        if (!row || row.project.id !== projectId) return refuse("NotFound");
        if (row.sprintId !== sprintId) return refuse("ItemNotInSprint");

        await workItems.saveSprint(tx, row.id, null);
        await clearTimelines(workItems, tx, row, actor.id, now);
        await placeInBacklog(workItems, tx, projectId, row.id, null);
        return reload(tx, sprintId);
      }),
  };
}
