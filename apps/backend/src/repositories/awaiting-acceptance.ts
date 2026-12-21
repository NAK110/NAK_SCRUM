import type { Tx } from "../db";

export type AwaitingAcceptanceRow = {
  number: number;
  type: "story" | "bug";
  title: string;
  storyPoints: number | null;
  project: { id: number; key: string; name: string };
  sprint: { id: number; name: string };
  assignee: { id: number; name: string } | null;
};

export const awaitingAcceptanceRepository = {
  // * The same rule as accepting: a Story or Bug in In Review, not archived, in an active Sprint.
  async listForProductOwner(tx: Tx, personId: number): Promise<AwaitingAcceptanceRow[]> {
    const rows = await tx.workItem.findMany({
      where: {
        type: { in: ["story", "bug"] },
        status: "in_review",
        archivedAt: null,
        sprint: { state: "active" },
        project: { memberships: { some: { personId, role: "product_owner", removedAt: null } } },
      },
      orderBy: [{ projectId: "asc" }, { number: "asc" }],
      select: {
        number: true,
        type: true,
        title: true,
        storyPoints: true,
        project: { select: { id: true, key: true, name: true } },
        sprint: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
    });
    return rows.flatMap(({ type, sprint, ...row }) => (sprint && (type === "story" || type === "bug") ? [{ ...row, type, sprint }] : []));
  },
};
