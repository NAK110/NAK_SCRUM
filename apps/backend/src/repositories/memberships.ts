import type { MembershipRole } from "@nak/shared";
import type { Tx } from "../db";

export type MembershipRecord = {
  id: number;
  projectId: number;
  personId: number;
  role: MembershipRole;
  removedAt: Date | null;
};

export const membershipsRepository = {
  findByPerson(tx: Tx, projectId: number, personId: number): Promise<MembershipRecord | null> {
    return tx.membership.findUnique({ where: { projectId_personId: { projectId, personId } } });
  },

  async create(tx: Tx, data: { projectId: number; personId: number; role: MembershipRole }): Promise<void> {
    await tx.membership.create({ data });
  },

  async update(tx: Tx, id: number, changes: { role?: MembershipRole; removedAt?: Date | null }): Promise<void> {
    await tx.membership.update({ where: { id }, data: changes });
  },
};
