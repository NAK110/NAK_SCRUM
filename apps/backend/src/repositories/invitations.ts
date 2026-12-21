import type { Tx } from "../db";
import type { InvitationRecord } from "./people";

export const invitationsRepository = {
  findById(tx: Tx, id: number): Promise<InvitationRecord | null> {
    return tx.invitation.findUnique({ where: { id } });
  },

  async create(tx: Tx, data: { personId: number; invitedById: number; createdAt: Date }): Promise<void> {
    await tx.invitation.create({ data });
  },

  async cancel(tx: Tx, id: number, at: Date): Promise<void> {
    await tx.invitation.update({ where: { id }, data: { cancelledAt: at } });
  },

  async acceptIfPending(tx: Tx, id: number, at: Date): Promise<boolean> {
    const accepted = await tx.invitation.updateMany({
      where: { id, acceptedAt: null, cancelledAt: null },
      data: { acceptedAt: at },
    });
    return accepted.count > 0;
  },
};
