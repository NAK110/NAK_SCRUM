import type { SprintState, WorkItemStatus } from "@nak/shared";
import type { Tx } from "../db";
import { toDay } from "./to-day";

export type BurndownSprintRow = {
  projectId: number;
  state: SprintState;
  startDate: string;
  endDate: string;
  startedAt: Date | null;
  closedAt: Date | null;
};

export type BurndownEventRow = { occurredAt: Date } & (
  | { kind: "scope_added" | "scope_removed" }
  | { kind: "story_points_changed"; oldValue: number | null }
  | { kind: "status_changed"; newValue: { status: WorkItemStatus } }
);

export type BurndownItemRow = {
  sprintId: number | null;
  // * Whether closing the Sprint recorded a result for the item.
  hasSprintResult: boolean;
  storyPoints: number | null;
  events: BurndownEventRow[];
};

const scopeKinds = ["scope_added" as const, "scope_removed" as const];

export const burndownRepository = {
  async findSprint(tx: Tx, id: number): Promise<BurndownSprintRow | null> {
    const row = await tx.sprint.findUnique({ where: { id } });
    return row && { ...row, startDate: toDay(row.startDate), endDate: toDay(row.endDate) };
  },

  // * Every Story and Bug that was in the Sprint at any time since it started.
  async listItems(tx: Tx, sprintId: number): Promise<BurndownItemRow[]> {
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
      sprintId: row.sprintId,
      hasSprintResult: row.sprintResults.length > 0,
      storyPoints: row.storyPoints,
      events: row.historyEvents as BurndownEventRow[],
    }));
  },
};
