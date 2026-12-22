import type { Person } from "@nak/shared";
import type { Repositories } from "../repositories";
import { createBacklogRankingServices, type BacklogRankingServices } from "./backlog-ranking";
import { createAssignmentServices, type AssignmentServices } from "./assignments";
import { createAcceptanceServices, type AcceptanceServices } from "./acceptance";
import { createArchiveServices, type ArchiveServices } from "./archive";
import { createBlockedServices, type BlockedServices } from "./blocked";
import { createBoardServices, type BoardServices } from "./board";
import { createBugServices, type BugServices } from "./bugs";
import { createBurndownServices, type BurndownServices } from "./burndown";
import { createDailyReminderServices, type DailyReminderServices } from "./daily-reminders";
import { createCommentServices, type CommentServices } from "./comments";
import { createEpicServices, type EpicServices } from "./epics";
import { createMyWorkServices, type MyWorkServices } from "./my-work";
import { createNotificationServices, type NotificationServices } from "./notifications";
import { createOrphanedWorkServices, type OrphanedWorkServices } from "./orphaned-work";
import { createPeopleServices, type PeopleServices } from "./people";
import { createProjectServices, type ProjectServices } from "./projects";
import { createSprintClosingServices, type SprintClosingServices } from "./sprint-closing";
import { createSprintServices, type SprintServices } from "./sprints";
import { createStoryPointServices, type StoryPointServices } from "./story-points";
import { createStoryServices, type StoryServices } from "./stories";
import { createTaskServices, type TaskServices } from "./tasks";
import { pendingInvitation, statusOf, toPerson } from "./person";
import { ok, refuse, type Result } from "./result";
import { createRetrospectiveServices, type RetrospectiveServices } from "./retrospectives";

export type { Result } from "./result";

export type ServicesOptions = {
  repositories: Repositories;
  firstAdminEmail: string;
};

export type SignInInput = {
  email: string;
  name: string;
  emailVerified: boolean;
};

export type Services = PeopleServices & ProjectServices & StoryServices & TaskServices & CommentServices & EpicServices & BugServices & ArchiveServices & StoryPointServices & AssignmentServices & SprintServices & OrphanedWorkServices & BacklogRankingServices & BoardServices & AcceptanceServices & SprintClosingServices & BurndownServices & BlockedServices & MyWorkServices & NotificationServices & DailyReminderServices & RetrospectiveServices & {
  signIn(input: SignInInput, now: Date): Promise<Result<Person>>;
  identify(authUserId: string, now: Date): Promise<Result<Person>>;
};

export function createServices({ repositories, firstAdminEmail }: ServicesOptions): Services {
  const { people, invitations, connection } = repositories;

  return {
    ...createPeopleServices(repositories),
    ...createProjectServices(repositories),
    ...createStoryServices(repositories),
    ...createCommentServices(repositories),
    ...createTaskServices(repositories),
    ...createEpicServices(repositories),
    ...createBugServices(repositories),
    ...createStoryPointServices(repositories),
    ...createAssignmentServices(repositories),
    ...createSprintServices(repositories),
    ...createOrphanedWorkServices(repositories),
    ...createBacklogRankingServices(repositories),
    ...createArchiveServices(repositories),
    ...createBoardServices(repositories),
    ...createAcceptanceServices(repositories),
    ...createSprintClosingServices(repositories),
    ...createBurndownServices(repositories),
    ...createBlockedServices(repositories),
    ...createMyWorkServices(repositories),
    ...createNotificationServices(repositories),
    ...createDailyReminderServices(repositories),
    ...createRetrospectiveServices(repositories),

    async identify(authUserId) {
      const person = await people.findByAuthUserId(connection, authUserId);
      if (!person) return refuse("NotSignedIn");
      if (person.deactivatedAt) return refuse("PersonDeactivated");
      return ok(toPerson(person));
    },

    async signIn(input, now) {
      if (!input.emailVerified) return refuse("EmailNotVerified");
      const email = input.email.toLowerCase();
      const existing = await people.findRowByEmail(connection, email);

      if (!existing) {
        if (email !== firstAdminEmail.toLowerCase()) return refuse("NotInvited");
        const created = await people.create(connection, { email, name: input.name, isAdministrator: true });
        return ok(toPerson(created));
      }

      const status = statusOf(existing);
      if (status === "deactivated") return refuse("PersonDeactivated");
      if (status === "invitation_cancelled") return refuse("NotInvited");

      const pending = pendingInvitation(existing);
      if (!pending) return ok(toPerson(existing));
      return repositories.transaction(async (tx) => {
        // ! Accept only while the invitation is still pending: a cancel may have committed since the read above.
        const accepted = await invitations.acceptIfPending(tx, pending.id, now);
        if (!accepted) return refuse("NotInvited");
        const person = await people.update(tx, existing.id, input.name ? { name: input.name } : {});
        return ok(toPerson(person));
      });
    },
  };
}
