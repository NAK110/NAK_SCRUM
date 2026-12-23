import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { devUsers } from "@nak/shared";
import { createRepositories } from "../src/repositories";
import { seedDevData } from "../src/seed-dev-data";
import { createClock, db, givenAdministrator, resetDatabase, rules } from "./helpers";

const clock = createClock();
const seed = () => seedDevData(createRepositories(db), clock.now());
const signInAs = async (email: string) => {
  const signedIn = await rules.signIn({ email, name: "", emailVerified: true }, clock.now());
  if (!signedIn.ok) throw new Error(`could not sign in ${email}: ${signedIn.refusal}`);
  return signedIn.value;
};

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("seeding development users", () => {
  it("creates an Administrator and a demo Project with one person in each role", async () => {
    await seed();

    const [admin, owner, master, member] = await Promise.all(devUsers.map((user) => signInAs(user.email)));
    const projects = await rules.listProjects(admin!);

    expect(admin).toMatchObject({ isAdministrator: true });
    expect(projects.ok && projects.value).toMatchObject([{ key: "DEMO" }]);
    expect(projects.ok && projects.value[0]!.members.map(({ personId, role }) => [personId, role])).toEqual(
      expect.arrayContaining([
        [owner!.id, "product_owner"],
        [master!.id, "scrum_master"],
        [member!.id, "team_member"],
      ]),
    );
  });

  it("can run again, and on a database that already has an Administrator", async () => {
    const existing = await givenAdministrator();

    await seed();
    await seed();

    const projects = await rules.listProjects(existing);
    expect(projects.ok && projects.value).toHaveLength(1);
  });
});
