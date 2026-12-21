import type { SprintState, WorkItemStatus } from "@nak/shared";
import type { Tx } from "../db";

export type SprintItemRow = {
  id: number;
  number: number;
  type: "epic" | "story" | "bug" | "task";
  title: string;
  storyPoints: number | null;
  project: { key: string };
  tasks: { number: number; title: string; status: WorkItemStatus }[];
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

export type SprintRow = SprintRecord & { workItems: SprintItemRow[] };

// * A Sprint's dates are calendar dates with no time zone, so they travel as YYYY-MM-DD text and never as a Date.
const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

const withItems = {
  workItems: {
    where: { archivedAt: null, type: { in: ["story" as const, "bug" as const] } },
    orderBy: { backlogRank: "asc" as const },
    select: {
      id: true,
      number: true,
      type: true,
      title: true,
      storyPoints: true,
      project: { select: { key: true } },
      tasks: {
        where: { archivedAt: null },
        orderBy: { number: "asc" as const },
        select: { number: true, title: true, status: true },
      },
    },
  },
};

type StoredSprint = Omit<SprintRecord, "startDate" | "endDate"> & { startDate: Date; endDate: Date };

const toRecord = <T extends StoredSprint>(row: T) => ({ ...row, startDate: toDay(row.startDate), endDate: toDay(row.endDate) });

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

  async findRecordById(tx: Tx, id: number): Promise<SprintRecord | null> {
    const row = await tx.sprint.findUnique({ where: { id } });
    return row && toRecord(row);
  },

  async findRowById(tx: Tx, id: number): Promise<SprintRow | null> {
    const row = await tx.sprint.findUnique({ where: { id }, include: withItems });
    return row && toRecord(row);
  },

  async listRowsByProject(tx: Tx, projectId: number): Promise<SprintRow[]> {
    const rows = await tx.sprint.findMany({
      where: { projectId },
      include: withItems,
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
    });
    return rows.map(toRecord);
  },
};
