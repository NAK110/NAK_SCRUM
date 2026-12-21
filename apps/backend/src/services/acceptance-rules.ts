import type { Acceptance, MembershipRole } from "@nak/shared";
import type { WorkItemRow } from "../repositories";

// * Acceptance is the Product Owner's decision, so a Scrum Master or an Administrator can't make it (ADR 0001 gives them other decisions).
export const canDecideAcceptance = (role: MembershipRole | undefined) => role === "product_owner";

// * Whether the Product Owner may accept or send back this item right now. The service checks the same rules, in order, to name the refusal.
export const canAcceptNow = (role: MembershipRole | undefined, row: Pick<WorkItemRow, "type" | "status" | "archivedAt" | "sprint">) =>
  canDecideAcceptance(role) &&
  (row.type === "story" || row.type === "bug") &&
  row.status === "in_review" &&
  !row.archivedAt &&
  row.sprint?.state === "active";

export const acceptanceOf = (row: Pick<WorkItemRow, "acceptedAt" | "acceptedBy">): Acceptance | null =>
  row.acceptedAt && row.acceptedBy ? { acceptedBy: row.acceptedBy, acceptedAt: row.acceptedAt.toISOString() } : null;

// * An Epic without Stories isn't Done. Archived Stories are already left out of epicStories.
export const epicProgress = (row: Pick<WorkItemRow, "epicStories">) => {
  const storiesDone = row.epicStories.filter((story) => story.status === "done").length;
  return { storiesDone, done: row.epicStories.length > 0 && storiesDone === row.epicStories.length };
};
