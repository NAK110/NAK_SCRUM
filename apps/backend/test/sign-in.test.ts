import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createClock,
  db,
  firstAdminEmail,
  givenAdministrator,
  givenMember,
  resetDatabase,
  rules,
} from "./helpers";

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

  it("lets an invited person sign in and takes their name from Google", async () => {
    const admin = await givenAdministrator();
    await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());

    const result = await rules.signIn(
      { email: "grace@nak.test", name: "Grace Hopper", emailVerified: true },
      clock.now(),
    );

    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({ name: "Grace Hopper", isAdministrator: false }),
    });
  });

  it("recognises the first Administrator on every later sign-in", async () => {
    const input = { email: firstAdminEmail, name: "Ada Admin", emailVerified: true };
    const first = await rules.signIn(input, clock.now());
    clock.advanceDays(1);
    const second = await rules.signIn(input, clock.now());

    expect(second).toEqual(first);
  });

  it("keeps the name a person had when they first signed in", async () => {
    const admin = await givenAdministrator();
    await givenMember(admin, "grace@nak.test", "Grace Hopper");

    const later = await rules.signIn(
      { email: "grace@nak.test", name: "G. Hopper", emailVerified: true },
      clock.now(),
    );

    expect(later).toEqual({ ok: true, value: expect.objectContaining({ name: "Grace Hopper" }) });
  });

  it("matches the email address without regard to letter case", async () => {
    const admin = await givenAdministrator();
    await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());

    const result = await rules.signIn(
      { email: "Grace@NAK.test", name: "Grace", emailVerified: true },
      clock.now(),
    );

    expect(result.ok).toBe(true);
  });

  it("refuses an email address that Google has not verified", async () => {
    const admin = await givenAdministrator();
    await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());

    const result = await rules.signIn(
      { email: "grace@nak.test", name: "Grace", emailVerified: false },
      clock.now(),
    );

    expect(result).toEqual({ ok: false, refusal: "EmailNotVerified" });
  });

  it("refuses a different address than the one that was invited", async () => {
    const admin = await givenAdministrator();
    await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());

    const result = await rules.signIn(
      { email: "grace.other@nak.test", name: "Grace", emailVerified: true },
      clock.now(),
    );

    expect(result).toEqual({ ok: false, refusal: "NotInvited" });
  });
});
