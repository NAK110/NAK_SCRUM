import type { BugPriority, HistoryKind, SprintState, WorkItemStatus } from "@nak/shared";
import { Prisma } from "../generated/prisma/client";
import type { Tx } from "../db";

export type JsonValue = Prisma.JsonValue;

export type HistoryEventRecord = {
  id: number;
  kind: HistoryKind;
  oldValue: JsonValue;
  newValue: JsonValue;
  occurredAt: Date;
  actor: { id: number; name: string };
};

export type SprintWindow = { id: number; name: string; state: SprintState; startDate: string; endDate: string };
export type PersonName = { id: number; name: string };
export type TimelineRecord = { startDate: string; dueDate: string };

export type WorkItemRow = {
  id: number;
  number: number;
  type: "epic" | "story" | "bug" | "task";
  title: string;
  description: string;
  stepsToReproduce: string | null;
  priority: BugPriority | null;
  createdById: number;
  status: WorkItemStatus;
  blockedReason: string | null;
  storyPoints: number | null;
  sprintId: number | null;
  assignee: PersonName | null;
  timeline: TimelineRecord | null;
  version: number;
  archivedAt: Date | null;
  acceptedAt: Date | null;
  acceptedBy: PersonName | null;
  project: { id: number; key: string };
  sprint: SprintWindow | null;
  epic: { number: number; title: string } | null;
  epicStories: { id: number; number: number; title: string; storyPoints: number | null; status: WorkItemStatus }[];
  story: { id: number; number: number; title: string; sprint: SprintWindow | null; timeline: TimelineRecord | null } | null;
  tasks: {
    id: number;
    number: number;
    title: string;
    status: WorkItemStatus;
    archivedAt: Date | null;
    assignee: PersonName | null;
    timeline: TimelineRecord | null;
  }[];
  acceptanceCriteria: { text: string }[];
  historyEvents: HistoryEventRecord[];
};

export type BacklogRow = {
  number: number;
  title: string;
  type: "epic" | "story" | "bug" | "task";
  description: string;
  stepsToReproduce: string | null;
  storyPoints: number | null;
  project: { key: string };
  epic: { number: number } | null;
  _count: { acceptanceCriteria: number };
};

export type AssignedRow = {
  number: number;
  type: "story" | "bug" | "task";
  title: string;
  status: WorkItemStatus;
  project: { key: string };
  assignee: PersonName & { deactivatedAt: Date | null };
  sprint: { id: number; name: string; state: SprintState } | null;
  story: { sprint: { id: number; name: string; state: SprintState } | null } | null;
};

export type NewHistoryEvent = {
  workItemId: number;
  actorId: number;
  kind: HistoryKind;
  oldValue: JsonValue;
  newValue: JsonValue;
  occurredAt: Date;
  sprintId?: number;
};

const sprintSelect = { select: { id: true, name: true, state: true, startDate: true, endDate: true } };
const assigneeSelect = { select: { id: true, name: true } };

const toDay = (date: Date) => date.toISOString().slice(0, 10);
const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

// * Timelines and Sprint dates are calendar dates with no time zone, so they travel as YYYY-MM-DD text and never as a Date.
const timelineOf = (row: { startDate: Date | null; dueDate: Date | null }): TimelineRecord | null =>
  row.startDate && row.dueDate ? { startDate: toDay(row.startDate), dueDate: toDay(row.dueDate) } : null;

const windowOf = <T extends { startDate: Date; endDate: Date }>(sprint: T | null) =>
  sprint && { ...sprint, startDate: toDay(sprint.startDate), endDate: toDay(sprint.endDate) };

const withDetails = {
  project: { select: { id: true, key: true } },
  epic: { select: { number: true, title: true } },
  epicStories: {
    where: { archivedAt: null },
    orderBy: { backlogRank: "asc" as const },
    select: { id: true, number: true, title: true, storyPoints: true, status: true },
  },
  sprint: sprintSelect,
  assignee: assigneeSelect,
  acceptedBy: assigneeSelect,
  story: { select: { id: true, number: true, title: true, startDate: true, dueDate: true, sprint: sprintSelect } },
  tasks: {
    orderBy: { number: "asc" as const },
    select: {
      id: true,
      number: true,
      title: true,
      status: true,
      archivedAt: true,
      startDate: true,
      dueDate: true,
      assignee: assigneeSelect,
    },
  },
  acceptanceCriteria: { orderBy: { position: "asc" as const }, select: { text: true } },
  historyEvents: {
    orderBy: { id: "asc" as const },
    include: { actor: { select: { id: true, name: true } } },
  },
};

// * A SQL NULL and a JSON null are different in a JSONB column, and Prisma wants the choice spelled out.
const toJsonInput = (value: JsonValue) => (value === null ? Prisma.DbNull : value);

type StoredRow = Awaited<ReturnType<typeof findStored>>;

function findStored(tx: Tx, where: Prisma.WorkItemWhereInput) {
  return tx.workItem.findFirst({ where, include: withDetails });
}

function toRow(row: NonNullable<StoredRow>): WorkItemRow {
  return {
    ...row,
    sprint: windowOf(row.sprint),
    timeline: timelineOf(row),
    story: row.story && { ...row.story, sprint: windowOf(row.story.sprint), timeline: timelineOf(row.story) },
    tasks: row.tasks.map((task) => ({ ...task, timeline: timelineOf(task) })),
  };
}

export const workItemsRepository = {
  async takeNextNumber(tx: Tx, projectId: number): Promise<number> {
    // * The update locks the Project row until the transaction ends, so two creations never read the same counter.
    const project = await tx.project.update({
      where: { id: projectId },
      data: { nextItemNumber: { increment: 1 } },
      select: { nextItemNumber: true },
    });
    return project.nextItemNumber - 1;
  },

  async createStory(
    tx: Tx,
    data: {
      projectId: number;
      number: number;
      title: string;
      description: string;
      epicId: number | null;
      createdById: number;
      backlogRank: string;
    },
  ): Promise<number> {
    return (await tx.workItem.create({ data: { ...data, type: "story" }, select: { id: true } })).id;
  },

  async createEpic(
    tx: Tx,
    data: { projectId: number; number: number; title: string; description: string; createdById: number },
  ): Promise<number> {
    return (await tx.workItem.create({ data: { ...data, type: "epic" }, select: { id: true } })).id;
  },

  async createBug(
    tx: Tx,
    data: {
      projectId: number;
      number: number;
      title: string;
      description: string;
      stepsToReproduce: string;
      priority: BugPriority | null;
      createdById: number;
      backlogRank: string;
    },
  ): Promise<number> {
    return (await tx.workItem.create({ data: { ...data, type: "bug" }, select: { id: true } })).id;
  },

  async createTask(
    tx: Tx,
    data: { projectId: number; number: number; title: string; description: string; createdById: number; storyId: number },
  ): Promise<number> {
    return (await tx.workItem.create({ data: { ...data, type: "task" }, select: { id: true } })).id;
  },

  async findByKey(tx: Tx, projectKey: string, number: number): Promise<WorkItemRow | null> {
    const row = await findStored(tx, { number, project: { key: projectKey } });
    return row && toRow(row);
  },

  async findById(tx: Tx, id: number): Promise<WorkItemRow | null> {
    const row = await findStored(tx, { id });
    return row && toRow(row);
  },

  listBacklog(tx: Tx, projectId: number): Promise<BacklogRow[]> {
    return tx.workItem.findMany({
      where: { projectId, type: { in: ["story", "bug"] }, archivedAt: null, sprintId: null },
      orderBy: { backlogRank: "asc" },
      select: {
        number: true,
        title: true,
        type: true,
        description: true,
        stepsToReproduce: true,
        storyPoints: true,
        project: { select: { key: true } },
        epic: { select: { number: true } },
        _count: { select: { acceptanceCriteria: true } },
      },
    });
  },

  async listOpenAssigned(tx: Tx, projectId: number): Promise<AssignedRow[]> {
    const rows = await tx.workItem.findMany({
      where: { projectId, type: { in: ["story", "bug", "task"] }, archivedAt: null, status: { not: "done" }, assigneeId: { not: null } },
      orderBy: { number: "asc" },
      select: {
        number: true,
        type: true,
        title: true,
        status: true,
        project: { select: { key: true } },
        assignee: { select: { id: true, name: true, deactivatedAt: true } },
        sprint: sprintSelect,
        story: { select: { sprint: sprintSelect } },
      },
    });
    return rows.flatMap((row) => (row.assignee && row.type !== "epic" ? [{ ...row, type: row.type, assignee: row.assignee }] : []));
  },

  listEpics(tx: Tx, projectId: number): Promise<{ number: number; title: string; project: { key: string } }[]> {
    return tx.workItem.findMany({
      where: { projectId, type: "epic", archivedAt: null },
      orderBy: { number: "asc" },
      select: { number: true, title: true, project: { select: { key: true } } },
    });
  },

  // * Matching on the version makes a second save of the same version change nothing, so it can be refused.
  // ! This relies on PostgreSQL's default READ COMMITTED level: the second writer waits for the row lock, then re-checks the version and matches no row. A stricter level would raise a serialization error instead.
  async saveIfVersion(
    tx: Tx,
    id: number,
    version: number,
    changes: {
      title: string;
      description: string;
      stepsToReproduce?: string;
      priority?: BugPriority | null;
      epicId?: number | null;
    },
  ): Promise<boolean> {
    const saved = await tx.workItem.updateMany({
      where: { id, version },
      data: { ...changes, version: { increment: 1 } },
    });
    return saved.count > 0;
  },

  // * Holding the Project row lock until the transaction ends makes two rankings of one Backlog wait for each other.
  async lockProject(tx: Tx, projectId: number): Promise<void> {
    await tx.$queryRaw`SELECT id FROM project WHERE id = ${projectId} FOR UPDATE`;
  },

  listRanks(tx: Tx, projectId: number): Promise<{ id: number; backlogRank: string | null }[]> {
    return tx.workItem.findMany({
      where: { projectId, type: { in: ["story", "bug"] }, archivedAt: null, sprintId: null },
      orderBy: { backlogRank: "asc" },
      select: { id: true, backlogRank: true },
    });
  },

  async saveRank(tx: Tx, id: number, backlogRank: string): Promise<void> {
    await tx.workItem.update({ where: { id }, data: { backlogRank } });
  },

  async saveSprint(tx: Tx, id: number, sprintId: number | null): Promise<void> {
    await tx.workItem.update({ where: { id }, data: { sprintId } });
  },

  async saveAssignee(tx: Tx, id: number, assigneeId: number): Promise<void> {
    await tx.workItem.update({ where: { id }, data: { assigneeId } });
  },

  async saveTimeline(tx: Tx, id: number, timeline: TimelineRecord | null): Promise<void> {
    await tx.workItem.update({
      where: { id },
      data: { startDate: timeline && toDate(timeline.startDate), dueDate: timeline && toDate(timeline.dueDate) },
    });
  },

  // * Accepting sets the Status and the record of who accepted and when in one write, so a Done item always has both.
  async saveAcceptance(tx: Tx, id: number, acceptedById: number, acceptedAt: Date): Promise<void> {
    await tx.workItem.update({ where: { id }, data: { status: "done", acceptedById, acceptedAt } });
  },

  async saveStoryPoints(tx: Tx, id: number, storyPoints: number): Promise<void> {
    await tx.workItem.update({ where: { id }, data: { storyPoints } });
  },

  // * Only rows that aren't Archived yet are touched, so the caller records history for exactly the items this call archived.
  async archive(tx: Tx, ids: number[], now: Date): Promise<number[]> {
    const open = await tx.workItem.findMany({ where: { id: { in: ids }, archivedAt: null }, select: { id: true } });
    await tx.workItem.updateMany({
      where: { id: { in: open.map((item) => item.id) } },
      data: { archivedAt: now, version: { increment: 1 } },
    });
    return open.map((item) => item.id);
  },

  async replaceCriteria(tx: Tx, workItemId: number, texts: string[]): Promise<void> {
    await tx.acceptanceCriterion.deleteMany({ where: { workItemId } });
    await tx.acceptanceCriterion.createMany({
      data: texts.map((text, position) => ({ workItemId, position, text })),
    });
  },

  async addHistory(tx: Tx, events: NewHistoryEvent[]): Promise<void> {
    await tx.historyEvent.createMany({
      data: events.map((event) => ({
        ...event,
        oldValue: toJsonInput(event.oldValue),
        newValue: toJsonInput(event.newValue),
      })),
    });
  },
};
