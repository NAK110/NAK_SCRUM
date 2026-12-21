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
  storyPoints: number | null;
  sprintId: number | null;
  version: number;
  archivedAt: Date | null;
  project: { id: number; key: string };
  sprint: { id: number; name: string; state: SprintState } | null;
  epic: { number: number; title: string } | null;
  epicStories: { id: number; number: number; title: string; storyPoints: number | null }[];
  story: { number: number; title: string; sprint: { id: number; name: string; state: SprintState } | null } | null;
  tasks: { id: number; number: number; title: string; status: WorkItemStatus; archivedAt: Date | null }[];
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

export type NewHistoryEvent = {
  workItemId: number;
  actorId: number;
  kind: HistoryKind;
  oldValue: JsonValue;
  newValue: JsonValue;
  occurredAt: Date;
};

const withDetails = {
  project: { select: { id: true, key: true } },
  epic: { select: { number: true, title: true } },
  epicStories: {
    where: { archivedAt: null },
    orderBy: { backlogRank: "asc" as const },
    select: { id: true, number: true, title: true, storyPoints: true },
  },
  sprint: { select: { id: true, name: true, state: true } },
  story: { select: { number: true, title: true, sprint: { select: { id: true, name: true, state: true } } } },
  tasks: {
    orderBy: { number: "asc" as const },
    select: { id: true, number: true, title: true, status: true, archivedAt: true },
  },
  acceptanceCriteria: { orderBy: { position: "asc" as const }, select: { text: true } },
  historyEvents: {
    orderBy: { id: "asc" as const },
    include: { actor: { select: { id: true, name: true } } },
  },
};

// * A SQL NULL and a JSON null are different in a JSONB column, and Prisma wants the choice spelled out.
const toJsonInput = (value: JsonValue) => (value === null ? Prisma.DbNull : value);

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

  findByKey(tx: Tx, projectKey: string, number: number): Promise<WorkItemRow | null> {
    return tx.workItem.findFirst({ where: { number, project: { key: projectKey } }, include: withDetails });
  },

  findById(tx: Tx, id: number): Promise<WorkItemRow | null> {
    return tx.workItem.findUnique({ where: { id }, include: withDetails });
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
