import type { Tx } from "../db";

export type InvitationRecord = { id: number; acceptedAt: Date | null; cancelledAt: Date | null };

export type PersonRecord = {
  id: number;
  name: string;
  email: string;
  isAdministrator: boolean;
  deactivatedAt: Date | null;
};

export type PersonRow = PersonRecord & { invitations: InvitationRecord[] };

export type PersonChanges = { name?: string; isAdministrator?: boolean; deactivatedAt?: Date | null };

const withInvitations = { invitations: { orderBy: { id: "asc" as const } } };

export const peopleRepository = {
  findById(tx: Tx, id: number): Promise<PersonRecord | null> {
    return tx.person.findUnique({ where: { id } });
  },

  findRowById(tx: Tx, id: number): Promise<PersonRow | null> {
    return tx.person.findUnique({ where: { id }, include: withInvitations });
  },

  findRowByEmail(tx: Tx, email: string): Promise<PersonRow | null> {
    return tx.person.findUnique({ where: { email }, include: withInvitations });
  },

  async findByAuthUserId(tx: Tx, authUserId: string): Promise<PersonRecord | null> {
    const authUser = await tx.authUser.findUnique({ where: { id: authUserId }, include: { person: true } });
    return authUser?.person ?? null;
  },

  listRows(tx: Tx): Promise<PersonRow[]> {
    return tx.person.findMany({ include: withInvitations, orderBy: { id: "asc" } });
  },

  create(tx: Tx, data: { email: string; name: string; isAdministrator?: boolean }): Promise<PersonRow> {
    return tx.person.create({ data, include: withInvitations });
  },

  update(tx: Tx, id: number, changes: PersonChanges): Promise<PersonRow> {
    return tx.person.update({ where: { id }, data: changes, include: withInvitations });
  },

  async lockAdministrators(tx: Tx): Promise<void> {
    await tx.$queryRaw`SELECT id FROM person WHERE is_administrator FOR UPDATE`;
  },

  findAdministratorRows(tx: Tx): Promise<PersonRow[]> {
    return tx.person.findMany({ where: { isAdministrator: true }, include: withInvitations });
  },
};
