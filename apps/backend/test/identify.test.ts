import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createClock,
  db,
  deactivate,
  givenPerson,
  givenSignedInUser,
  resetDatabase,
  rules,
} from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("identifying who a session belongs to", () => {
  it("returns the person behind a signed-in user", async () => {
    const person = await givenPerson({ email: "grace@nak.test", name: "Grace" });
    const authUserId = await givenSignedInUser(person.id);

    const result = await rules.identify(authUserId, clock.now());

    expect(result).toEqual({
      ok: true,
      value: { id: person.id, name: "Grace", email: "grace@nak.test", isAdministrator: false },
    });
  });

  it("refuses a session after its person is deactivated", async () => {
    const person = await givenPerson({ email: "leaver@nak.test" });
    const authUserId = await givenSignedInUser(person.id);
    await deactivate(person.id, clock.now());

    const result = await rules.identify(authUserId, clock.now());

    expect(result).toEqual({ ok: false, refusal: "PersonDeactivated" });
  });

  it("refuses a user that is not linked to any person", async () => {
    const result = await rules.identify("unknown-user", clock.now());

    expect(result).toEqual({ ok: false, refusal: "NotSignedIn" });
  });
});
