import { createDb } from "../src/db";
import { createRules } from "../src/rules";
import { testDatabaseUrl } from "./prepare-database";

export const firstAdminEmail = "first.admin@nak.test";

export function createClock(start = new Date("2026-03-02T01:00:00.000Z")) {
  let current = start;
  return {
    now: () => current,
    advanceDays(days: number) {
      current = new Date(current.getTime() + days * 24 * 60 * 60 * 1000);
    },
  };
}

export const db = createDb(testDatabaseUrl);

export const rules = createRules({ db, firstAdminEmail });

export async function resetDatabase() {
  await db.$executeRawUnsafe(
    'TRUNCATE TABLE "session", "account", "verification", "user", "person" RESTART IDENTITY CASCADE',
  );
}

export function givenPerson(input: {
  email: string;
  name?: string;
  isAdministrator?: boolean;
  deactivatedAt?: Date;
}) {
  return db.person.create({
    data: {
      email: input.email,
      name: input.name ?? "Invited Person",
      isAdministrator: input.isAdministrator ?? false,
      deactivatedAt: input.deactivatedAt ?? null,
    },
  });
}

export async function givenSignedInUser(personId: number, authUserId = "auth-user-1") {
  const person = await db.person.findUniqueOrThrow({ where: { id: personId } });
  await db.authUser.create({
    data: { id: authUserId, name: person.name, email: person.email, emailVerified: true, personId },
  });
  return authUserId;
}

export function deactivate(personId: number, at: Date) {
  return db.person.update({ where: { id: personId }, data: { deactivatedAt: at } });
}
