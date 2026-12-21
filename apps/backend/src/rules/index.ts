import type { Person } from "@nak/shared";
import type { Db } from "../db";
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

export type Rules = {
  signIn(input: SignInInput, now: Date): Promise<Result<Person>>;
  identify(authUserId: string, now: Date): Promise<Result<Person>>;
};

function toPerson(row: { id: number; name: string; email: string; isAdministrator: boolean }): Person {
  return { id: row.id, name: row.name, email: row.email, isAdministrator: row.isAdministrator };
}

export function createRules({ db, firstAdminEmail }: RulesOptions): Rules {
  return {
    async identify(authUserId) {
      const authUser = await db.authUser.findUnique({
        where: { id: authUserId },
        include: { person: true },
      });
      if (!authUser?.person) return refuse("NotSignedIn");
      if (authUser.person.deactivatedAt) return refuse("PersonDeactivated");
      return ok(toPerson(authUser.person));
    },

    async signIn(input) {
      if (!input.emailVerified) return refuse("EmailNotVerified");
      const email = input.email.toLowerCase();
      const existing = await db.person.findUnique({ where: { email } });
      if (existing?.deactivatedAt) return refuse("PersonDeactivated");
      if (existing) return ok(toPerson(existing));
      if (email !== firstAdminEmail.toLowerCase()) return refuse("NotInvited");
      const created = await db.person.create({
        data: { email, name: input.name, isAdministrator: true },
      });
      return ok(toPerson(created));
    },
  };
}
