import type { Db, Tx } from "../db";
import { awaitingAcceptanceRepository } from "./awaiting-acceptance";
import { blockedRepository } from "./blocked";
import { boardRepository } from "./board";
import { burndownRepository } from "./burndown";
import { commentsRepository } from "./comments";
import { invitationsRepository } from "./invitations";
import { membershipsRepository } from "./memberships";
import { myWorkRepository } from "./my-work";
import { notificationsRepository } from "./notifications";
import { peopleRepository } from "./people";
import { projectsRepository } from "./projects";
import { remindersRepository } from "./reminders";
import { retrospectivesRepository } from "./retrospectives";
import { sessionsRepository } from "./sessions";
import { sprintsRepository } from "./sprints";
import { workItemsRepository } from "./work-items";

export type { Tx } from "../db";
export type { AwaitingAcceptanceRow } from "./awaiting-acceptance";
export type { BoardCardRow, BoardItemRow, BoardRow } from "./board";
export type { BurndownEventRow, BurndownItemRow, BurndownSprintRow } from "./burndown";
export type { CommentRow } from "./comments";
export type { MembershipRecord } from "./memberships";
export type { MyWorkRow } from "./my-work";
export type { NewNotificationRecord, NotificationRow } from "./notifications";
export type { ProjectRow } from "./projects";
export type { ReminderItemRow } from "./reminders";
export type { RetrospectiveEntryRow } from "./retrospectives";
export type { NewSprintResult, SprintItemRow, SprintPastEnd, SprintRecord, SprintResultRow, SprintRow } from "./sprints";
export type { AssignedRow, HistoryEventRecord, JsonValue, NewHistoryEvent, PersonName, SprintWindow, TimelineRecord, WorkItemRow } from "./work-items";
export type { InvitationRecord, PersonChanges, PersonRecord, PersonRow } from "./people";

export class UniqueViolation extends Error {
  constructor() {
    super("A unique constraint was violated");
  }
}

// ? PostgreSQL reports a unique violation as Prisma error P2002, for example when two invitations race.
function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

export function createRepositories(db: Db) {
  return {
    people: peopleRepository,
    invitations: invitationsRepository,
    memberships: membershipsRepository,
    projects: projectsRepository,
    sessions: sessionsRepository,
    sprints: sprintsRepository,
    workItems: workItemsRepository,
    comments: commentsRepository,
    board: boardRepository,
    burndown: burndownRepository,
    blocked: blockedRepository,
    awaitingAcceptance: awaitingAcceptanceRepository,
    myWork: myWorkRepository,
    notifications: notificationsRepository,
    reminders: remindersRepository,
    retrospectives: retrospectivesRepository,

    // * A single read or write that needs no transaction of its own.
    connection: db satisfies Tx,

    async transaction<T>(action: (tx: Tx) => Promise<T>): Promise<T> {
      try {
        return await db.$transaction(action);
      } catch (error) {
        if (isUniqueViolation(error)) throw new UniqueViolation();
        throw error;
      }
    },
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
