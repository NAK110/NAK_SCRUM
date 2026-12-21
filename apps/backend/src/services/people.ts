import type { PersonListItem } from "@nak/shared";
import { UniqueViolation, type PersonChanges, type PersonRow, type Repositories, type Tx } from "../repositories";
import { createAdministratorAccess } from "./access";
import { type Actor, toListItem, statusOf } from "./person";
import { ok, refuse, type Result } from "./result";

export type PeopleServices = {
  invitePerson(actor: Actor, input: { email: string }, now: Date): Promise<Result<PersonListItem>>;
  cancelInvitation(actor: Actor, invitationId: number, now: Date): Promise<Result<null>>;
  setAdministrator(actor: Actor, personId: number, isAdministrator: boolean): Promise<Result<PersonListItem>>;
  deactivatePerson(actor: Actor, personId: number, now: Date): Promise<Result<PersonListItem>>;
  reactivatePerson(actor: Actor, personId: number): Promise<Result<PersonListItem>>;
  listPeople(actor: Actor): Promise<Result<PersonListItem[]>>;
  listDirectory(actor: Actor): Promise<Result<{ id: number; name: string; email: string }[]>>;
};

export function createPeopleServices(repositories: Repositories): PeopleServices {
  const { people, invitations, sessions } = repositories;
  const { asAdministrator } = createAdministratorAccess(repositories);

  async function isLastSignedInAdministrator(tx: Tx, personId: number): Promise<boolean> {
    // * FOR UPDATE makes two Administrators who step down at the same moment wait for each other.
    await people.lockAdministrators(tx);
    // * Only a person who has signed in counts: an invited or cancelled Administrator may never get in.
    const administrators = await people.findAdministratorRows(tx);
    const active = administrators.filter((row) => statusOf(row) === "active");
    return active.length === 1 && active[0]?.id === personId;
  }

  async function withPerson(
    tx: Tx,
    personId: number,
    action: (target: PersonRow) => Promise<Result<PersonListItem>>,
  ): Promise<Result<PersonListItem>> {
    const target = await people.findRowById(tx, personId);
    return target ? action(target) : refuse("NotFound");
  }

  async function saved(tx: Tx, personId: number, changes: PersonChanges): Promise<Result<PersonListItem>> {
    return ok(toListItem(await people.update(tx, personId, changes)));
  }

  return {
    async invitePerson(actor, input, now) {
      try {
        return await asAdministrator(actor, async (tx) => {
          const email = input.email.toLowerCase();
          const existing = await people.findRowByEmail(tx, email);
          if (existing?.deactivatedAt) return refuse("PersonDeactivated");
          if (existing && statusOf(existing) !== "invitation_cancelled") return refuse("PersonAlreadyExists");

          const personId = existing?.id ?? (await people.create(tx, { email, name: email })).id;
          await invitations.create(tx, { personId, invitedById: actor.id, createdAt: now });
          return saved(tx, personId, {});
        });
      } catch (error) {
        if (error instanceof UniqueViolation) return refuse("PersonAlreadyExists");
        throw error;
      }
    },

    cancelInvitation: (actor, invitationId, now) =>
      asAdministrator(actor, async (tx) => {
        const invitation = await invitations.findById(tx, invitationId);
        if (!invitation) return refuse("NotFound");
        if (invitation.acceptedAt || invitation.cancelledAt) return refuse("InvitationNotPending");

        await invitations.cancel(tx, invitationId, now);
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
          await sessions.deleteForPerson(tx, personId);
          return saved(tx, personId, { deactivatedAt: target.deactivatedAt ?? now });
        }),
      ),

    reactivatePerson: (actor, personId) =>
      asAdministrator(actor, (tx) => withPerson(tx, personId, () => saved(tx, personId, { deactivatedAt: null }))),

    listDirectory: () =>
      repositories.transaction(async (tx) => {
        const rows = await people.listRows(tx);
        const available = rows.filter((row) => ["active", "invited"].includes(statusOf(row)));
        return ok(available.map(({ id, name, email }) => ({ id, name, email })));
      }),

    listPeople: (actor) =>
      asAdministrator(actor, async (tx) => {
        const rows = await people.listRows(tx);
        return ok(rows.map(toListItem));
      }),
  };
}
