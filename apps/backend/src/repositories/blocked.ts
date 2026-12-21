import type { Tx } from "../db";

export const blockedRepository = {
  // * A null reason removes the mark. The reason and the time are set and cleared together.
  async save(tx: Tx, id: number, reason: string | null, now: Date): Promise<void> {
    await tx.workItem.update({ where: { id }, data: { blockedReason: reason, blockedAt: reason === null ? null : now } });
  },
};
