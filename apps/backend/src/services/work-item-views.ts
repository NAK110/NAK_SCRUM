import type { MembershipRole, Story, Task } from "@nak/shared";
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
    description: row.description,
    acceptanceCriteria: row.acceptanceCriteria.map((criterion) => criterion.text),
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
