import type { Bug, Epic, MembershipRole, Story, Task, WorkItem } from "@nak/shared";
import type { WorkItemRow } from "../repositories";
import type { Actor } from "./person";

export function parseKey(key: string): { projectKey: string; number: number } | null {
  const match = /^([A-Z][A-Z0-9]{1,9})-([1-9]\d{0,8})$/.exec(key);
  return match ? { projectKey: match[1]!, number: Number(match[2]) } : null;
}

export const keyOf = (row: { number: number; project: { key: string } }) => `${row.project.key}-${row.number}`;

export const roleIn = (project: { memberships: { personId: number; role: MembershipRole }[] }, actor: Actor) =>
  project.memberships.find((member) => member.personId === actor.id)?.role;

export const canWriteStories = (role: MembershipRole | undefined) =>
  role === "product_owner" || role === "scrum_master";

export const canWriteTasks = (role: MembershipRole | undefined) =>
  role === "scrum_master" || role === "team_member";

export const canEditBug = (role: MembershipRole | undefined, actor: Actor, row: Pick<WorkItemRow, "createdById">) =>
  canWriteStories(role) || (role !== undefined && row.createdById === actor.id);

// TODO: Replace with a rank that can sit between two others when Product Owners can reorder the Backlog.
export const bottomRank = (number: number) => String(number).padStart(10, "0");

export const isOpenForTasks = (row: Pick<WorkItemRow, "status">) =>
  row.status !== "in_review" && row.status !== "done";

const historyOf = (row: WorkItemRow) =>
  row.historyEvents.map((event) => ({
    id: event.id,
    kind: event.kind,
    actor: event.actor,
    occurredAt: event.occurredAt.toISOString(),
    oldValue: event.oldValue,
    newValue: event.newValue,
  }));

export function toStory(row: WorkItemRow, role: MembershipRole | undefined): Story {
  return {
    type: "story",
    key: keyOf(row),
    title: row.title,
    projectId: row.project.id,
    description: row.description,
    acceptanceCriteria: row.acceptanceCriteria.map((criterion) => criterion.text),
    epic: row.epic && { key: `${row.project.key}-${row.epic.number}`, title: row.epic.title },
    status: row.status,
    version: row.version,
    canEdit: canWriteStories(role),
    canAddTask: canWriteTasks(role) && isOpenForTasks(row),
    tasks: row.tasks.map((task) => ({
      key: `${row.project.key}-${task.number}`,
      title: task.title,
      status: task.status,
    })),
    history: historyOf(row),
  };
}

export function toTask(row: WorkItemRow, role: MembershipRole | undefined): Task {
  const story = row.story!;
  return {
    type: "task",
    key: keyOf(row),
    title: row.title,
    description: row.description,
    status: row.status,
    story: { key: `${row.project.key}-${story.number}`, title: story.title },
    version: row.version,
    canEdit: canWriteTasks(role),
    history: historyOf(row),
  };
}

export function toEpic(row: WorkItemRow, role: MembershipRole | undefined): Epic {
  return {
    type: "epic",
    key: keyOf(row),
    projectId: row.project.id,
    title: row.title,
    description: row.description,
    stories: row.epicStories.map((story) => ({ key: `${row.project.key}-${story.number}`, title: story.title })),
    version: row.version,
    canEdit: canWriteStories(role),
    history: historyOf(row),
  };
}

export function toBug(row: WorkItemRow, role: MembershipRole | undefined, actor: Actor): Bug {
  return {
    type: "bug",
    key: keyOf(row),
    projectId: row.project.id,
    title: row.title,
    description: row.description,
    stepsToReproduce: row.stepsToReproduce ?? "",
    priority: row.priority,
    status: row.status,
    version: row.version,
    canEdit: canEditBug(role, actor, row),
    canSetPriority: canWriteStories(role),
    history: historyOf(row),
  };
}

export function toWorkItem(row: WorkItemRow, role: MembershipRole | undefined, actor: Actor): WorkItem {
  if (row.type === "task") return toTask(row, role);
  if (row.type === "epic") return toEpic(row, role);
  if (row.type === "bug") return toBug(row, role, actor);
  return toStory(row, role);
}
