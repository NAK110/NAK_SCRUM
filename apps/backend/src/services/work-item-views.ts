import type { Bug, Epic, MembershipRole, MissingPiece, Story, Task, WorkItem } from "@nak/shared";
import type { WorkItemRow } from "../repositories";
import { acceptanceOf, canAcceptNow, epicProgress } from "./acceptance-rules";
import { canSetBlocked } from "./blocked-rules";
import type { Actor } from "./person";

export function parseKey(key: string): { projectKey: string; number: number } | null {
  const match = /^([A-Z][A-Z0-9]{1,9})-([1-9]\d{0,8})$/.exec(key);
  return match ? { projectKey: match[1]!, number: Number(match[2]) } : null;
}

export const keyOf = (row: { number: number; project: { key: string } }) => `${row.project.key}-${row.number}`;

export const roleIn = (project: { memberships: { personId: number; role: MembershipRole }[] } | null | undefined, actor: Actor) =>
  project?.memberships.find((member) => member.personId === actor.id)?.role;

export const isScrumMaster = (role: MembershipRole | undefined) => role === "scrum_master";

export const canWriteStories = (role: MembershipRole | undefined) =>
  role === "product_owner" || role === "scrum_master";

export const canWriteTasks = (role: MembershipRole | undefined) =>
  isScrumMaster(role) || role === "team_member";

export const canArchive = (role: MembershipRole | undefined, row: Pick<WorkItemRow, "type" | "archivedAt">) => {
  if (row.archivedAt) return false;
  return row.type === "task" ? isScrumMaster(role) : canWriteStories(role);
};

export const canEditBug = (role: MembershipRole | undefined, actor: Actor, row: Pick<WorkItemRow, "createdById">) =>
  canWriteStories(role) || (role !== undefined && row.createdById === actor.id);

export const rankAt = (position: number) => String(position).padStart(10, "0");

// * A new item takes its number as its rank. Ranking renumbers the items from 1, and an item's number is always greater than the count of items before it, so a new item still sorts last.
export const bottomRank = rankAt;

export const isOpenForTasks = (row: Pick<WorkItemRow, "status">) =>
  row.status !== "in_review" && row.status !== "done";

export const canSetStoryPoints = isScrumMaster;

// * ADR 0001: only the Scrum Master sets an Assignee or a Timeline.
export const canAssign = (role: MembershipRole | undefined, row: Pick<WorkItemRow, "archivedAt">) =>
  isScrumMaster(role) && !row.archivedAt;

type ReadinessRow = Pick<WorkItemRow, "type" | "description" | "stepsToReproduce" | "storyPoints"> & {
  criteriaCount: number;
};

export function missingOf(row: ReadinessRow): MissingPiece[] {
  const missing: MissingPiece[] = [];
  if (row.type === "story") {
    if (row.description.trim() === "") missing.push("description");
    if (row.criteriaCount === 0) missing.push("acceptance_criteria");
  }
  if (row.type === "bug" && (row.stepsToReproduce ?? "").trim() === "") missing.push("steps_to_reproduce");
  if (row.storyPoints === null) missing.push("story_points");
  return missing;
}

// * The Ready rule for a WorkItemRow. Anything that puts an item into a Sprint calls this, so the rule lives in one place.
export const readinessOf = (row: Pick<WorkItemRow, "type" | "description" | "stepsToReproduce" | "storyPoints" | "acceptanceCriteria">) =>
  missingOf({ ...row, criteriaCount: row.acceptanceCriteria.length });

const historyOf = (row: WorkItemRow) =>
  row.historyEvents.map((event) => ({
    id: event.id,
    kind: event.kind,
    actor: event.actor,
    occurredAt: event.occurredAt.toISOString(),
    oldValue: event.oldValue,
    newValue: event.newValue,
  }));

const assignmentOf = (row: WorkItemRow, role: MembershipRole | undefined) => ({
  assignee: row.assignee,
  timeline: row.timeline,
  canAssign: canAssign(role, row),
});

const acceptanceStateOf = (row: WorkItemRow, role: MembershipRole | undefined) => ({
  acceptance: acceptanceOf(row),
  canAccept: canAcceptNow(role, row),
});

const blockedOf = (row: WorkItemRow, role: MembershipRole | undefined, actor: Actor) => ({
  blockedReason: row.blockedReason,
  canSetBlocked: canSetBlocked(role, actor.id, row),
});

const sprintRef = (sprint: { id: number; name: string } | null) => sprint && { id: sprint.id, name: sprint.name };

export function toStory(row: WorkItemRow, role: MembershipRole | undefined, actor: Actor): Story {
  return {
    type: "story",
    key: keyOf(row),
    title: row.title,
    projectId: row.project.id,
    description: row.description,
    acceptanceCriteria: row.acceptanceCriteria.map((criterion) => criterion.text),
    epic: row.epic && { key: `${row.project.key}-${row.epic.number}`, title: row.epic.title },
    status: row.status,
    storyPoints: row.storyPoints,
    sprint: sprintRef(row.sprint),
    ...assignmentOf(row, role),
    ...acceptanceStateOf(row, role),
    ...blockedOf(row, role, actor),
    missing: missingOf({ ...row, criteriaCount: row.acceptanceCriteria.length }),
    version: row.version,
    archived: row.archivedAt !== null,
    canArchive: canArchive(role, row),
    canEdit: canWriteStories(role) && !row.archivedAt,
    canSetStoryPoints: canSetStoryPoints(role) && !row.archivedAt,
    canAddTask: canWriteTasks(role) && isOpenForTasks(row) && !row.archivedAt,
    // * An Archived Story still lists its Tasks, which were Archived with it. Otherwise a Task that was Archived on its own is hidden.
    tasks: row.tasks.filter((task) => row.archivedAt || !task.archivedAt).map((task) => ({
      key: `${row.project.key}-${task.number}`,
      title: task.title,
      status: task.status,
      assignee: task.assignee,
      timeline: task.timeline,
    })),
    history: historyOf(row),
  };
}

export function toTask(row: WorkItemRow, role: MembershipRole | undefined, actor: Actor): Task {
  const story = row.story!;
  return {
    type: "task",
    key: keyOf(row),
    title: row.title,
    description: row.description,
    status: row.status,
    projectId: row.project.id,
    story: { key: `${row.project.key}-${story.number}`, title: story.title },
    sprint: sprintRef(story.sprint),
    ...assignmentOf(row, role),
    ...blockedOf(row, role, actor),
    version: row.version,
    archived: row.archivedAt !== null,
    canArchive: canArchive(role, row),
    canEdit: canWriteTasks(role) && !row.archivedAt,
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
    ...epicProgress(row),
    storyPoints: row.epicStories.reduce((total, story) => total + (story.storyPoints ?? 0), 0),
    version: row.version,
    archived: row.archivedAt !== null,
    canArchive: canArchive(role, row),
    canEdit: canWriteStories(role) && !row.archivedAt,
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
    storyPoints: row.storyPoints,
    sprint: sprintRef(row.sprint),
    ...assignmentOf(row, role),
    ...acceptanceStateOf(row, role),
    ...blockedOf(row, role, actor),
    missing: missingOf({ ...row, criteriaCount: row.acceptanceCriteria.length }),
    version: row.version,
    archived: row.archivedAt !== null,
    canArchive: canArchive(role, row),
    canEdit: canEditBug(role, actor, row) && !row.archivedAt,
    canSetPriority: canWriteStories(role) && !row.archivedAt,
    canSetStoryPoints: canSetStoryPoints(role) && !row.archivedAt,
    history: historyOf(row),
  };
}

export function toWorkItem(row: WorkItemRow, role: MembershipRole | undefined, actor: Actor): WorkItem {
  if (row.type === "task") return toTask(row, role, actor);
  if (row.type === "epic") return toEpic(row, role);
  if (row.type === "bug") return toBug(row, role, actor);
  return toStory(row, role, actor);
}
