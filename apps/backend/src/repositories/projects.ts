import type { MembershipRole } from "@nak/shared";
import type { Tx } from "../db";

export type ProjectRow = {
  id: number;
  name: string;
  key: string;
  sprintLengthDays: number;
  memberships: { id: number; personId: number; role: MembershipRole; person: { name: string; email: string; deactivatedAt: Date | null } }[];
};

const withCurrentMembers = {
  memberships: {
    where: { removedAt: null },
    orderBy: { id: "asc" as const },
    include: { person: { select: { name: true, email: true, deactivatedAt: true } } },
  },
};

export const projectsRepository = {
  findRowById(tx: Tx, id: number): Promise<ProjectRow | null> {
    return tx.project.findUnique({ where: { id }, include: withCurrentMembers });
  },

  async lockById(tx: Tx, id: number): Promise<void> {
    await tx.$queryRaw`SELECT id FROM project WHERE id = ${id} FOR UPDATE`;
  },

  async keyExists(tx: Tx, key: string): Promise<boolean> {
    return (await tx.project.findUnique({ where: { key }, select: { id: true } })) !== null;
  },

  listRows(tx: Tx): Promise<ProjectRow[]> {
    return tx.project.findMany({ include: withCurrentMembers, orderBy: { id: "asc" } });
  },

  listRowsFor(tx: Tx, personId: number): Promise<ProjectRow[]> {
    return tx.project.findMany({
      where: { memberships: { some: { personId, removedAt: null } } },
      include: withCurrentMembers,
      orderBy: { id: "asc" },
    });
  },

  async create(tx: Tx, data: { name: string; key: string; sprintLengthDays?: number }): Promise<number> {
    return (await tx.project.create({ data, select: { id: true } })).id;
  },
};
