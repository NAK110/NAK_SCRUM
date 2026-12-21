import type { SprintState, WorkItemStatus } from "@nak/shared";
import type { Tx } from "../db";
import type { PersonName, TimelineRecord } from "./work-items";

export type SprintItemRow = {
  id: number;
  number: number;
  type: "epic" | "story" | "bug" | "task";
  title: string;
  status: WorkItemStatus;
  storyPoints: number | null;
  project: { key: string };
  assignee: PersonName | null;
  timeline: TimelineRecord | null;
  tasks: { number: number; title: string; status: WorkItemStatus; assignee: PersonName | null; timeline: TimelineRecord | null }[];
};

export type SprintRecord = {
  id: number;
  projectId: number;
  name: string;
  goal: string;
  startDate: string;
  endDate: string;
  state: SprintState;
};

export type SprintResultRow = {
  statusAtClose: WorkItemStatus;
  storyPoints: number | null;
  destination: "none" | "sprint" | "backlog";
  destinationSprint: { id: number; name: string } | null;
  assignee: PersonName | null;
  workItem: { number: number; title: string; type: "epic" | "story" | "bug" | "task"; project: { key: string } };
};

export type SprintRow = SprintRecord & { closedAt: Date | null; workItems: SprintItemRow[]; results: SprintResultRow[] };

export type NewSprintResult = {
  sprintId: number;
  workItemId: number;
  statusAtClose: WorkItemStatus;
  storyPoints: number | null;
  assigneeId: number | null;
  destination: SprintResultRow["destination"];
  destinationSprintId: number | null;
};

export type SprintPastEnd = { id: number; projectId: number; name: string; endDate: string; scrumMasterId: number | null };

// * A Sprint's dates are calendar dates with no time zone, so they travel as YYYY-MM-DD text and never as a Date.
const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

const assigneeSelect = { select: { id: true, name: true } };

const timelineOf = (row: { startDate: Date | null; dueDate: Date | null }): TimelineRecord | null =>
  row.startDate && row.dueDate ? { startDate: toDay(row.startDate), dueDate: toDay(row.dueDate) } : null;

const withItems = {
  results: {
    orderBy: { workItem: { number: "asc" as const } },
    select: {
      statusAtClose: true,
      storyPoints: true,
      destination: true,
      destinationSprint: { select: { id: true, name: true } },
      assignee: assigneeSelect,
      workItem: { select: { number: true, title: true, type: true, project: { select: { key: true } } } },
    },
  },
  workItems: {
    where: { archivedAt: null, type: { in: ["story" as const, "bug" as const] } },
    orderBy: { backlogRank: "asc" as const },
    select: {
      id: true,
      number: true,
      type: true,
      title: true,
      status: true,
      storyPoints: true,
      startDate: true,
      dueDate: true,
      assignee: assigneeSelect,
      project: { select: { key: true } },
      tasks: {
        where: { archivedAt: null },
        orderBy: { number: "asc" as const },
        select: { number: true, title: true, status: true, startDate: true, dueDate: true, assignee: assigneeSelect },
      },
    },
  },
};

type Dated = { startDate: Date | null; dueDate: Date | null };
type StoredTask = Omit<SprintItemRow["tasks"][number], "timeline"> & Dated;
type StoredItem = Omit<SprintItemRow, "timeline" | "tasks"> & Dated & { tasks: StoredTask[] };
type StoredSprint = Omit<SprintRecord, "startDate" | "endDate"> & { startDate: Date; endDate: Date; closedAt: Date | null };

const toRecord = <T extends StoredSprint>(row: T) => ({ ...row, startDate: toDay(row.startDate), endDate: toDay(row.endDate) });

const toItem = (item: StoredItem): SprintItemRow => ({
  ...item,
  timeline: timelineOf(item),
  tasks: item.tasks.map((task) => ({ ...task, timeline: timelineOf(task) })),
});

const toRow = ({ workItems, results, ...sprint }: StoredSprint & { workItems: StoredItem[]; results: SprintResultRow[] }): SprintRow => ({
  ...toRecord(sprint),
  workItems: workItems.map(toItem),
  results,
});

export type SprintDates = { startDate: string; endDate: string };

export const sprintsRepository = {
  async create(
    tx: Tx,
    data: { projectId: number; name: string; goal: string } & SprintDates,
  ): Promise<number> {
    const created = await tx.sprint.create({
      data: { ...data, startDate: toDate(data.startDate), endDate: toDate(data.endDate) },
      select: { id: true },
    });
    return created.id;
  },

  async update(tx: Tx, id: number, data: { name: string; goal: string } & SprintDates): Promise<void> {
    await tx.sprint.update({
      where: { id },
      data: { ...data, startDate: toDate(data.startDate), endDate: toDate(data.endDate) },
    });
  },

  async start(tx: Tx, id: number, startedAt: Date): Promise<void> {
    await tx.sprint.update({ where: { id }, data: { state: "active", startedAt } });
  },

  async close(tx: Tx, id: number, closedAt: Date): Promise<void> {
    await tx.sprint.update({ where: { id }, data: { state: "closed", closedAt } });
  },

  async saveResults(tx: Tx, results: NewSprintResult[]): Promise<void> {
    await tx.sprintResult.createMany({ data: results });
  },

  // * `today` is a Phnom Penh calendar day written YYYY-MM-DD. A Sprint is past its end date from the day after `endDate`.
  async listActivePastEnd(tx: Tx, today: string): Promise<SprintPastEnd[]> {
    const rows = await tx.sprint.findMany({
      where: { state: "active", endDate: { lt: toDate(today) } },
      orderBy: { id: "asc" },
      select: {
        id: true,
        projectId: true,
        name: true,
        endDate: true,
        project: { select: { memberships: { where: { role: "scrum_master", removedAt: null, person: { deactivatedAt: null } }, select: { personId: true } } } },
      },
    });
    return rows.map(({ project, endDate, ...sprint }) => ({
      ...sprint,
      endDate: toDay(endDate),
      scrumMasterId: project.memberships[0]?.personId ?? null,
    }));
  },

  async hasActive(tx: Tx, projectId: number): Promise<boolean> {
    return (await tx.sprint.count({ where: { projectId, state: "active" } })) > 0;
  },

  async findRecordById(tx: Tx, id: number): Promise<SprintRecord | null> {
    const row = await tx.sprint.findUnique({ where: { id } });
    return row && toRecord(row);
  },

  async findRowById(tx: Tx, id: number): Promise<SprintRow | null> {
    const row = await tx.sprint.findUnique({ where: { id }, include: withItems });
    return row && toRow(row);
  },

  async listRowsByProject(tx: Tx, projectId: number): Promise<SprintRow[]> {
    const rows = await tx.sprint.findMany({
      where: { projectId },
      include: withItems,
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
    });
    return rows.map(toRow);
  },
};
