import type { PersonListItem } from "@nak/shared";
import type { Db, Tx } from "../db";
import { type Actor, toListItem, type PersonRow, statusOf } from "./person";
import { ok, refuse, type Result } from "./result";

const withInvitations = { invitations: { orderBy: { id: "asc" as const } } };

async function requireAdministrator(tx: Tx, actor: Actor): Promise<Result<null>> {
  const row = await tx.person.findUnique({ where: { id: actor.id } });
  if (!row || row.deactivatedAt || !row.isAdministrator) return refuse("NotAdministrator");
  return ok(null);
}

async function isLastActiveAdministrator(tx: Tx, personId: number): Promise<boolean> {
  // * FOR UPDATE makes two Administrators who step down at the same moment wait for each other.
  const rows = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM person WHERE is_administrator AND deactivated_at IS NULL FOR UPDATE`;
  return rows.length === 1 && rows[0]?.id === personId;
}

export type PeopleRules = {
  invitePerson(actor: Actor, input: { email: string }, now: Date): Promise<Result<PersonListItem>>;
  cancelInvitation(actor: Actor, invitationId: number, now: Date): Promise<Result<null>>;
  setAdministrator(actor: Actor, personId: number, isAdministrator: boolean): Promise<Result<PersonListItem>>;
  deactivatePerson(actor: Actor, personId: number, now: Date): Promise<Result<PersonListItem>>;
  reactivatePerson(actor: Actor, personId: number): Promise<Result<PersonListItem>>;
  listPeople(actor: Actor): Promise<Result<PersonListItem[]>>;
};

export function createPeopleRules(db: Db): PeopleRules {
  return {
    invitePerson: (actor, input, now) =>
      db.$transaction(async (tx) => {
        const permitted = await requireAdministrator(tx, actor);
        if (!permitted.ok) return permitted;

        const email = input.email.toLowerCase();
        const existing: PersonRow | null = await tx.person.findUnique({
          where: { email },
          include: withInvitations,
        });
        if (existing?.deactivatedAt) return refuse("PersonDeactivated");
        if (existing && statusOf(existing) !== "invitation_cancelled") return refuse("PersonAlreadyExists");

        const personId = existing?.id ?? (await tx.person.create({ data: { email, name: email } })).id;
        await tx.invitation.create({ data: { personId, invitedById: actor.id, createdAt: now } });
        const saved = await tx.person.findUniqueOrThrow({ where: { id: personId }, include: withInvitations });
        return ok(toListItem(saved));
      }),

    cancelInvitation: (actor, invitationId, now) =>
      db.$transaction(async (tx) => {
        const permitted = await requireAdministrator(tx, actor);
        if (!permitted.ok) return permitted;

        const invitation = await tx.invitation.findUnique({ where: { id: invitationId } });
        if (!invitation) return refuse("NotFound");
        if (invitation.acceptedAt || invitation.cancelledAt) return refuse("InvitationNotPending");

        await tx.invitation.update({ where: { id: invitationId }, data: { cancelledAt: now } });
        return ok(null);
      }),

    setAdministrator: (actor, personId, isAdministrator) =>
      db.$transaction(async (tx) => {
        const permitted = await requireAdministrator(tx, actor);
        if (!permitted.ok) return permitted;

        const target = await tx.person.findUnique({ where: { id: personId } });
        if (!target) return refuse("NotFound");
        if (!isAdministrator && (await isLastActiveAdministrator(tx, personId))) {
          return refuse("LastAdministrator");
        }

        const saved = await tx.person.update({
          where: { id: personId },
          data: { isAdministrator },
          include: withInvitations,
        });
        return ok(toListItem(saved));
      }),

    deactivatePerson: (actor, personId, now) =>
      db.$transaction(async (tx) => {
        const permitted = await requireAdministrator(tx, actor);
        if (!permitted.ok) return permitted;

        const target = await tx.person.findUnique({ where: { id: personId } });
        if (!target) return refuse("NotFound");
        if (target.isAdministrator && !target.deactivatedAt && (await isLastActiveAdministrator(tx, personId))) {
          return refuse("LastAdministrator");
        }

        await tx.authSession.deleteMany({ where: { user: { personId } } });
        const saved = await tx.person.update({
          where: { id: personId },
          data: { deactivatedAt: target.deactivatedAt ?? now },
          include: withInvitations,
        });
        return ok(toListItem(saved));
      }),

    reactivatePerson: (actor, personId) =>
      db.$transaction(async (tx) => {
        const permitted = await requireAdministrator(tx, actor);
        if (!permitted.ok) return permitted;

        const target = await tx.person.findUnique({ where: { id: personId } });
        if (!target) return refuse("NotFound");

        const saved = await tx.person.update({
          where: { id: personId },
          data: { deactivatedAt: null },
          include: withInvitations,
        });
        return ok(toListItem(saved));
      }),

    async listPeople(actor) {
      return db.$transaction(async (tx) => {
        const permitted = await requireAdministrator(tx, actor);
        if (!permitted.ok) return permitted;
        const rows = await tx.person.findMany({ include: withInvitations, orderBy: { id: "asc" } });
        return ok(rows.map(toListItem));
      });
    },
  };
}
