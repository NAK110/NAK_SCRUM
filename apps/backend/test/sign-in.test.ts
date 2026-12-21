import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClock, db, firstAdminEmail, givenPerson, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("signing in", () => {
  it("lets the configured first Administrator sign in without an invitation", async () => {
    const result = await rules.signIn(
      { email: firstAdminEmail, name: "Ada Admin", emailVerified: true },
      clock.now(),
    );

    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({ name: "Ada Admin", isAdministrator: true }),
    });
  });

  it("refuses a person who has not been invited", async () => {
    const result = await rules.signIn(
      { email: "stranger@nak.test", name: "Stranger", emailVerified: true },
      clock.now(),
    );

    expect(result).toEqual({ ok: false, refusal: "NotInvited" });
  });

  it("lets an invited person sign in", async () => {
    await givenPerson({ email: "grace@nak.test", name: "Grace Invited" });

    const result = await rules.signIn(
      { email: "grace@nak.test", name: "Grace Google", emailVerified: true },
      clock.now(),
    );

    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({ name: "Grace Invited", isAdministrator: false }),
    });
  });

  it("recognises the first Administrator on every later sign-in", async () => {
    const input = { email: firstAdminEmail, name: "Ada Admin", emailVerified: true };
    const first = await rules.signIn(input, clock.now());
    clock.advanceDays(1);
    const second = await rules.signIn(input, clock.now());

    expect(second).toEqual(first);
  });

  it("matches the email address without regard to letter case", async () => {
    await givenPerson({ email: "grace@nak.test" });

    const result = await rules.signIn(
      { email: "Grace@NAK.test", name: "Grace", emailVerified: true },
      clock.now(),
    );

    expect(result.ok).toBe(true);
  });

  it("refuses a person who has been deactivated", async () => {
    await givenPerson({ email: "leaver@nak.test", deactivatedAt: new Date("2026-02-01T00:00:00Z") });

    const result = await rules.signIn(
      { email: "leaver@nak.test", name: "Leaver", emailVerified: true },
      clock.now(),
    );

    expect(result).toEqual({ ok: false, refusal: "PersonDeactivated" });
  });

  it("refuses an email address that Google has not verified", async () => {
    await givenPerson({ email: "grace@nak.test" });

    const result = await rules.signIn(
      { email: "grace@nak.test", name: "Grace", emailVerified: false },
      clock.now(),
    );

    expect(result).toEqual({ ok: false, refusal: "EmailNotVerified" });
  });
});
