import type { Person } from "@nak/shared";
import type { Db } from "../db";
import { createPeopleRules, type PeopleRules } from "./people";
import { pendingInvitation, statusOf, toPerson } from "./person";
import { ok, refuse, type Result } from "./result";

export type { Result } from "./result";

export type RulesOptions = {
  db: Db;
  firstAdminEmail: string;
};

export type SignInInput = {
  email: string;
  name: string;
  emailVerified: boolean;
};

export type Rules = PeopleRules & {
  signIn(input: SignInInput, now: Date): Promise<Result<Person>>;
  identify(authUserId: string, now: Date): Promise<Result<Person>>;
};

export function createRules({ db, firstAdminEmail }: RulesOptions): Rules {
  return {
    ...createPeopleRules(db),

    async identify(authUserId) {
      const authUser = await db.authUser.findUnique({
        where: { id: authUserId },
        include: { person: { include: { invitations: true } } },
      });
      if (!authUser?.person) return refuse("NotSignedIn");
      if (authUser.person.deactivatedAt) return refuse("PersonDeactivated");
      return ok(toPerson(authUser.person));
    },

    async signIn(input, now) {
      if (!input.emailVerified) return refuse("EmailNotVerified");
      const email = input.email.toLowerCase();
      const existing = await db.person.findUnique({ where: { email }, include: { invitations: true } });

      if (!existing) {
        if (email !== firstAdminEmail.toLowerCase()) return refuse("NotInvited");
        const created = await db.person.create({
          data: { email, name: input.name, isAdministrator: true },
          include: { invitations: true },
        });
        return ok(toPerson(created));
      }

      const status = statusOf(existing);
      if (status === "deactivated") return refuse("PersonDeactivated");
      if (status === "invitation_cancelled") return refuse("NotInvited");

      const pending = pendingInvitation(existing);
      if (!pending) return ok(toPerson(existing));
      const accepted = await db.$transaction(async (tx) => {
        await tx.invitation.update({ where: { id: pending.id }, data: { acceptedAt: now } });
        return tx.person.update({
          where: { id: existing.id },
          data: input.name ? { name: input.name } : {},
          include: { invitations: true },
        });
      });
      return ok(toPerson(accepted));
    },
  };
}
