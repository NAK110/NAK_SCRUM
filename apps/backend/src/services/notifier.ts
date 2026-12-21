import type { MembershipRole, NotificationKind } from "@nak/shared";
import type { ProjectRow, Repositories, Tx } from "../repositories";

export type NotificationDraft = {
  recipientId: number;
  kind: NotificationKind;
  workItemId?: number;
  sprintId?: number;
  onceKey?: string;
};

// * The one place that creates notifications. An action calls it inside its own transaction, after its History Event, so the action, its history, and its notifications are saved together or not at all.
// * A job that acts for no one passes a null actor and a `onceKey` on each draft, so running it twice creates nothing the second time.
export function createNotifier({ notifications }: Pick<Repositories, "notifications">) {
  return {
    async notify(tx: Tx, actorId: number | null, drafts: NotificationDraft[], now: Date): Promise<void> {
      const records = drafts
        .filter((draft) => draft.recipientId !== actorId)
        .map((draft) => ({
          recipientId: draft.recipientId,
          actorId,
          workItemId: draft.workItemId ?? null,
          sprintId: draft.sprintId ?? null,
          kind: draft.kind,
          onceKey: draft.onceKey ?? null,
          createdAt: now,
        }));
      await notifications.createMany(tx, records);
    },
  };
}

// * A Project has one Product Owner and one Scrum Master. A deactivated person can't sign in, so they get nothing.
export const holderOf = (project: Pick<ProjectRow, "memberships">, role: MembershipRole): number | undefined =>
  project.memberships.find((member) => member.role === role && member.person.deactivatedAt === null)?.personId;

export const dailyOnceKey = (kind: NotificationKind, recipientId: number, subjectId: number, day: string) =>
  `${kind}:${recipientId}:${subjectId}:${day}`;
