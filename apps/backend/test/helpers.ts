import { createDb } from "../src/db";
import { createRepositories } from "../src/repositories";
import { createServices } from "../src/services";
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

export const rules = createServices({ repositories: createRepositories(db), firstAdminEmail });

export async function resetDatabase() {
  await db.$executeRawUnsafe(
    'TRUNCATE TABLE "session", "account", "verification", "user", "person", "project" RESTART IDENTITY CASCADE',
  );
}

export async function givenSignedInUser(personId: number, authUserId = "auth-user-1") {
  const person = await db.person.findUniqueOrThrow({ where: { id: personId } });
  await db.authUser.create({
    data: { id: authUserId, name: person.name, email: person.email, emailVerified: true, personId },
  });
  return authUserId;
}

export async function givenAdministrator(email = firstAdminEmail, name = "Ada Admin") {
  const signedIn = await rules.signIn({ email, name, emailVerified: true }, createClock().now());
  if (!signedIn.ok) throw new Error(`could not sign in the first Administrator: ${signedIn.refusal}`);
  return signedIn.value;
}

export async function givenMember(admin: { id: number }, email: string, name = "Team Member") {
  const invited = await rules.invitePerson(admin, { email }, createClock().now());
  if (!invited.ok) throw new Error(`could not invite ${email}: ${invited.refusal}`);
  const signedIn = await rules.signIn({ email, name, emailVerified: true }, createClock().now());
  if (!signedIn.ok) throw new Error(`could not sign in ${email}: ${signedIn.refusal}`);
  return signedIn.value;
}
