import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createClock,
  db,
  givenAdministrator,
  givenMember,
  givenSignedInUser,
  resetDatabase,
  rules,
} from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("identifying who a session belongs to", () => {
  it("returns the person behind a signed-in user", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test", "Grace");
    const authUserId = await givenSignedInUser(grace.id);

    const result = await rules.identify(authUserId, clock.now());

    expect(result).toEqual({
      ok: true,
      value: { id: grace.id, name: "Grace", email: "grace@nak.test", isAdministrator: false },
    });
  });

  it("refuses a user that is not linked to any person", async () => {
    const result = await rules.identify("unknown-user", clock.now());

    expect(result).toEqual({ ok: false, refusal: "NotSignedIn" });
  });
});
