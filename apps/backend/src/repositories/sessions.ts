import type { Tx } from "../db";

export const sessionsRepository = {
  async deleteForPerson(tx: Tx, personId: number): Promise<void> {
    await tx.authSession.deleteMany({ where: { user: { personId } } });
  },
};
