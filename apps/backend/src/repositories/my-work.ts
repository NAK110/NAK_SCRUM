import type { WorkItemStatus } from "@nak/shared";
import type { Tx } from "../db";

export type MyWorkRow = {
  number: number;
  type: "story" | "bug" | "task";
  title: string;
  status: WorkItemStatus;
  blockedReason: string | null;
  dueDate: string | null;
  project: { id: number; key: string; name: string };
  sprint: { id: number; name: string };
  storyKey: string | null;
};

const sprintSelect = { select: { id: true, name: true } };

export const myWorkRepository = {
  // * Open means not Done and not Archived. A Task has no Sprint of its own, so it counts as in an active Sprint through its Story. Items in a Project the person has left are left out.
  async listOpenInActiveSprints(tx: Tx, personId: number): Promise<MyWorkRow[]> {
    const rows = await tx.workItem.findMany({
      where: {
        assigneeId: personId,
        type: { in: ["story", "bug", "task"] },
        archivedAt: null,
        status: { not: "done" },
        project: { memberships: { some: { personId, removedAt: null } } },
        OR: [{ sprint: { state: "active" } }, { story: { sprint: { state: "active" } } }],
      },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { projectId: "asc" }, { number: "asc" }],
      select: {
        number: true,
        type: true,
        title: true,
        status: true,
        blockedReason: true,
        dueDate: true,
        project: { select: { id: true, key: true, name: true } },
        sprint: sprintSelect,
        story: { select: { number: true, sprint: sprintSelect } },
      },
    });
    return rows.flatMap((row) => {
      const sprint = row.story ? row.story.sprint : row.sprint;
      if (!sprint || row.type === "epic") return [];
      return [
        {
          number: row.number,
          type: row.type,
          title: row.title,
          status: row.status,
          blockedReason: row.blockedReason,
          dueDate: row.dueDate && row.dueDate.toISOString().slice(0, 10),
          project: row.project,
          sprint,
          storyKey: row.story && `${row.project.key}-${row.story.number}`,
        },
      ];
    });
  },
};
