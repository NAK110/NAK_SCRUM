import type { SprintState } from "@nak/shared";
import type { Tx } from "../db";
import type { JsonValue } from "./work-items";

export type BurndownSprintRow = {
  projectId: number;
  state: SprintState;
  startDate: string;
  endDate: string;
  startedAt: Date | null;
  closedAt: Date | null;
};

export type BurndownItemRow = {
  // * Whether the item is in the Sprint now, or was when the Sprint closed.
  inSprintAtTheEnd: boolean;
  storyPoints: number | null;
  events: { kind: string; oldValue: JsonValue; newValue: JsonValue; occurredAt: Date }[];
};

const toDay = (date: Date) => date.toISOString().slice(0, 10);

const scopeKinds = ["scope_added" as const, "scope_removed" as const];

export const burndownRepository = {
  async findSprint(tx: Tx, id: number): Promise<BurndownSprintRow | null> {
    const row = await tx.sprint.findUnique({ where: { id } });
    return row && { ...row, startDate: toDay(row.startDate), endDate: toDay(row.endDate) };
  },

  // * Every Story and Bug that was in the Sprint at any time since it started. A closed Sprint's unfinished items have moved on, so its results say what it held.
  async listItems(tx: Tx, sprintId: number, state: SprintState): Promise<BurndownItemRow[]> {
    const rows = await tx.workItem.findMany({
      where: {
        type: { in: ["story", "bug"] },
        OR: [{ sprintId }, { sprintResults: { some: { sprintId } } }, { historyEvents: { some: { sprintId, kind: { in: scopeKinds } } } }],
      },
      select: {
        sprintId: true,
        storyPoints: true,
        sprintResults: { where: { sprintId }, select: { sprintId: true } },
        historyEvents: {
          where: { OR: [{ kind: { in: ["story_points_changed", "status_changed"] } }, { sprintId, kind: { in: scopeKinds } }] },
          orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
          select: { kind: true, oldValue: true, newValue: true, occurredAt: true },
        },
      },
    });
    return rows.map((row) => ({
      inSprintAtTheEnd: state === "closed" ? row.sprintResults.length > 0 : row.sprintId === sprintId,
      storyPoints: row.storyPoints,
      events: row.historyEvents as BurndownItemRow["events"],
    }));
  },
};
