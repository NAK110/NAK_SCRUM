import type { Tx } from "../db";

export type ReminderItemRow = {
  id: number;
  dueDate: string;
  assigneeId: number;
  assigneeActive: boolean;
  scrumMasterId: number | null;
};

const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

export const remindersRepository = {
  // * Open items with an Assignee and a due date up to `lastDay`, in an active Sprint. A Task has no Sprint of its own, so it counts through its Story. Done, Archived, and unassigned items are left out. A deactivated Assignee is flagged, so the Scrum Master is still told.
  async listOpenWithDueDateUpTo(tx: Tx, lastDay: string): Promise<ReminderItemRow[]> {
    const rows = await tx.workItem.findMany({
      where: {
        type: { in: ["story", "bug", "task"] },
        archivedAt: null,
        status: { not: "done" },
        dueDate: { lte: toDate(lastDay) },
        assigneeId: { not: null },
        OR: [{ sprint: { state: "active" } }, { story: { sprint: { state: "active" } } }],
      },
      orderBy: { id: "asc" },
      select: {
        id: true,
        dueDate: true,
        assigneeId: true,
        assignee: { select: { deactivatedAt: true } },
        project: {
          select: { memberships: { where: { role: "scrum_master", removedAt: null, person: { deactivatedAt: null } }, select: { personId: true } } },
        },
      },
    });
    return rows.flatMap((row) =>
      row.dueDate === null || row.assigneeId === null
        ? []
        : [{ id: row.id, dueDate: row.dueDate.toISOString().slice(0, 10), assigneeId: row.assigneeId, assigneeActive: row.assignee?.deactivatedAt === null, scrumMasterId: row.project.memberships[0]?.personId ?? null }],
    );
  },
};
