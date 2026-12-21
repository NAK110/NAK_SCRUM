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

// ? PostgreSQL reports a unique violation as Prisma error P2002, for example when two invitations race.
function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

async function isLastSignedInAdministrator(tx: Tx, personId: number): Promise<boolean> {
  // * FOR UPDATE makes two Administrators who step down at the same moment wait for each other.
  await tx.$queryRaw`SELECT id FROM person WHERE is_administrator FOR UPDATE`;
  // * Only a person who has signed in counts: an invited or cancelled Administrator may never get in.
  const administrators = await tx.person.findMany({
    where: { isAdministrator: true },
    include: withInvitations,
  });
  const active = administrators.filter((row) => statusOf(row) === "active");
  return active.length === 1 && active[0]?.id === personId;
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
  async function asAdministrator<T>(actor: Actor, action: (tx: Tx) => Promise<Result<T>>): Promise<Result<T>> {
    return db.$transaction(async (tx) => {
      const permitted = await requireAdministrator(tx, actor);
      return permitted.ok ? action(tx) : permitted;
    });
  }

  async function withPerson(
    tx: Tx,
    personId: number,
    action: (target: PersonRow) => Promise<Result<PersonListItem>>,
  ): Promise<Result<PersonListItem>> {
    const target = await tx.person.findUnique({ where: { id: personId }, include: withInvitations });
    return target ? action(target) : refuse("NotFound");
  }

  async function saved(tx: Tx, personId: number, data: object): Promise<Result<PersonListItem>> {
    const row = await tx.person.update({ where: { id: personId }, data, include: withInvitations });
    return ok(toListItem(row));
  }

  return {
    async invitePerson(actor, input, now) {
      try {
        return await asAdministrator(actor, async (tx) => {
          const email = input.email.toLowerCase();
          const existing = await tx.person.findUnique({ where: { email }, include: withInvitations });
          if (existing?.deactivatedAt) return refuse("PersonDeactivated");
          if (existing && statusOf(existing) !== "invitation_cancelled") return refuse("PersonAlreadyExists");

          const personId = existing?.id ?? (await tx.person.create({ data: { email, name: email } })).id;
          await tx.invitation.create({ data: { personId, invitedById: actor.id, createdAt: now } });
          return saved(tx, personId, {});
        });
      } catch (error) {
        if (isUniqueViolation(error)) return refuse("PersonAlreadyExists");
        throw error;
      }
    },

    cancelInvitation: (actor, invitationId, now) =>
      asAdministrator(actor, async (tx) => {
        const invitation = await tx.invitation.findUnique({ where: { id: invitationId } });
        if (!invitation) return refuse("NotFound");
        if (invitation.acceptedAt || invitation.cancelledAt) return refuse("InvitationNotPending");

        await tx.invitation.update({ where: { id: invitationId }, data: { cancelledAt: now } });
        return ok(null);
      }),

    setAdministrator: (actor, personId, isAdministrator) =>
      asAdministrator(actor, (tx) =>
        withPerson(tx, personId, async () => {
          if (!isAdministrator && (await isLastSignedInAdministrator(tx, personId))) {
            return refuse("LastAdministrator");
          }
          return saved(tx, personId, { isAdministrator });
        }),
      ),

    deactivatePerson: (actor, personId, now) =>
      asAdministrator(actor, (tx) =>
        withPerson(tx, personId, async (target) => {
          if (target.isAdministrator && !target.deactivatedAt && (await isLastSignedInAdministrator(tx, personId))) {
            return refuse("LastAdministrator");
          }
          await tx.authSession.deleteMany({ where: { user: { personId } } });
          return saved(tx, personId, { deactivatedAt: target.deactivatedAt ?? now });
        }),
      ),

    reactivatePerson: (actor, personId) =>
      asAdministrator(actor, (tx) => withPerson(tx, personId, () => saved(tx, personId, { deactivatedAt: null }))),

    listPeople: (actor) =>
      asAdministrator(actor, async (tx) => {
        const rows = await tx.person.findMany({ include: withInvitations, orderBy: { id: "asc" } });
        return ok(rows.map(toListItem));
      }),
  };
}
