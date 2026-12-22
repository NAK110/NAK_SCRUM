import type { RetrospectiveHeading, RetrospectiveSprint } from "@nak/shared";
import type { Tx } from "../db";

export type RetrospectiveEntryRow = {
  id: number;
  heading: RetrospectiveHeading;
  text: string;
  authorId: number;
  createdAt: Date;
  editedAt: Date | null;
  author: { id: number; name: string };
  sprint: { projectId: number };
};

const withDetails = {
  author: { select: { id: true, name: true } },
  sprint: { select: { projectId: true } },
};

export const retrospectivesRepository = {
  // * The active Sprint comes first, then closed Sprints from the last closed one back.
  async listSprints(tx: Tx, projectId: number): Promise<RetrospectiveSprint[]> {
    const rows = await tx.sprint.findMany({
      where: { projectId, state: { in: ["active", "closed"] } },
      orderBy: [{ closedAt: { sort: "desc", nulls: "first" } }, { id: "desc" }],
      select: { id: true, name: true, state: true },
    });
    return rows as RetrospectiveSprint[];
  },

  list(tx: Tx, sprintId: number): Promise<RetrospectiveEntryRow[]> {
    return tx.retrospectiveEntry.findMany({ where: { sprintId }, orderBy: { id: "asc" }, include: withDetails });
  },

  findById(tx: Tx, id: number): Promise<RetrospectiveEntryRow | null> {
    return tx.retrospectiveEntry.findUnique({ where: { id }, include: withDetails });
  },

  create(
    tx: Tx,
    data: { sprintId: number; heading: RetrospectiveHeading; text: string; authorId: number; createdAt: Date },
  ): Promise<RetrospectiveEntryRow> {
    return tx.retrospectiveEntry.create({ data, include: withDetails });
  },

  update(tx: Tx, id: number, changes: { text: string; editedAt: Date }): Promise<RetrospectiveEntryRow> {
    return tx.retrospectiveEntry.update({ where: { id }, data: changes, include: withDetails });
  },

  async delete(tx: Tx, id: number): Promise<void> {
    await tx.retrospectiveEntry.delete({ where: { id } });
  },
};
