import type { WorkItemStatus } from "@nak/shared";

export const statusLabels: Record<WorkItemStatus, string> = {
  to_do: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

export const workItemTypeLabels = { epic: "Epic", story: "Story", bug: "Bug", task: "Task" } as const;

export const pointsLabel = (points: number) => (points === 1 ? "1 point" : `${points} points`);

export const roleLabels = { product_owner: "Product Owner", scrum_master: "Scrum Master", team_member: "Team Member" } as const;
