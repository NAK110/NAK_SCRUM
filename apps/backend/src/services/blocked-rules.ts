import type { MembershipRole } from "@nak/shared";
import type { WorkItemRow } from "../repositories";

// * The same people who may move a card may set or remove its Blocked mark: the Scrum Master, and the Assignee when they are a Team Member. An Epic, an Archived item, and an item outside an active Sprint can't be marked.
// * A Task has no Sprint of its own, so it takes its Story's.
export const canSetBlocked = (role: MembershipRole | undefined, actorId: number, row: Pick<WorkItemRow, "type" | "archivedAt" | "assignee" | "sprint" | "story">) =>
  row.type !== "epic" &&
  !row.archivedAt &&
  (row.story ? row.story.sprint : row.sprint)?.state === "active" &&
  (role === "scrum_master" || (role === "team_member" && row.assignee?.id === actorId));
