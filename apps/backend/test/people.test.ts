import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../src/services/person";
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

describe("inviting people", () => {
  it("lets an Administrator invite a person, who can then sign in with that address", async () => {
    const admin = await givenAdministrator();

    const invited = await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());
    const signedIn = await rules.signIn(
      { email: "grace@nak.test", name: "Grace Hopper", emailVerified: true },
      clock.now(),
    );
    const people = await rules.listPeople(admin);

    expect(invited).toEqual({ ok: true, value: expect.objectContaining({ email: "grace@nak.test", status: "invited" }) });
    expect(signedIn).toEqual({ ok: true, value: expect.objectContaining({ name: "Grace Hopper" }) });
    expect(people).toEqual({
      ok: true,
      value: expect.arrayContaining([
        expect.objectContaining({ email: "grace@nak.test", name: "Grace Hopper", status: "active" }),
      ]),
    });
  });
});

describe("cancelling an invitation", () => {
  it("stops the invited person from signing in", async () => {
    const admin = await givenAdministrator();
    const invited = await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());
    if (!invited.ok) throw new Error("setup failed");

    const cancelled = await rules.cancelInvitation(admin, invited.value.invitationId!, clock.now());
    const signedIn = await rules.signIn(
      { email: "grace@nak.test", name: "Grace", emailVerified: true },
      clock.now(),
    );
    const people = await rules.listPeople(admin);

    expect(cancelled.ok).toBe(true);
    expect(signedIn).toEqual({ ok: false, refusal: "NotInvited" });
    expect(people).toEqual({
      ok: true,
      value: expect.arrayContaining([
        expect.objectContaining({ email: "grace@nak.test", status: "invitation_cancelled", invitationId: null }),
      ]),
    });
  });

  it("lets the Administrator invite the same address again", async () => {
    const admin = await givenAdministrator();
    const first = await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());
    if (!first.ok) throw new Error("setup failed");
    await rules.cancelInvitation(admin, first.value.invitationId!, clock.now());

    const again = await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());
    const signedIn = await rules.signIn(
      { email: "grace@nak.test", name: "Grace", emailVerified: true },
      clock.now(),
    );

    expect(again).toEqual({ ok: true, value: expect.objectContaining({ status: "invited" }) });
    expect(signedIn.ok).toBe(true);
  });

  it("refuses to cancel an invitation that was already used", async () => {
    const admin = await givenAdministrator();
    const invited = await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());
    if (!invited.ok) throw new Error("setup failed");
    await rules.signIn({ email: "grace@nak.test", name: "Grace", emailVerified: true }, clock.now());

    const result = await rules.cancelInvitation(admin, invited.value.invitationId!, clock.now());

    expect(result).toEqual({ ok: false, refusal: "InvitationNotPending" });
  });

  it("refuses an invitation that does not exist", async () => {
    const admin = await givenAdministrator();

    expect(await rules.cancelInvitation(admin, 9999, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("inviting someone who already has access", () => {
  it("refuses a person who is already invited or active", async () => {
    const admin = await givenAdministrator();
    await givenMember(admin, "grace@nak.test");
    await rules.invitePerson(admin, { email: "pending@nak.test" }, clock.now());

    const active = await rules.invitePerson(admin, { email: "Grace@NAK.test" }, clock.now());
    const pending = await rules.invitePerson(admin, { email: "pending@nak.test" }, clock.now());

    expect(active).toEqual({ ok: false, refusal: "PersonAlreadyExists" });
    expect(pending).toEqual({ ok: false, refusal: "PersonAlreadyExists" });
  });
});

describe("the Administrator permission", () => {
  it("lets an Administrator grant it, and the new Administrator can manage people", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test");

    const granted = await rules.setAdministrator(admin, grace.id, true);
    const invitedByGrace = await rules.invitePerson(grace, { email: "linus@nak.test" }, clock.now());

    expect(granted).toEqual({ ok: true, value: expect.objectContaining({ isAdministrator: true }) });
    expect(invitedByGrace.ok).toBe(true);
  });

  it("lets an Administrator remove it, and the person can no longer manage people", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test");
    await rules.setAdministrator(admin, grace.id, true);

    const removed = await rules.setAdministrator(admin, grace.id, false);
    const invitedByGrace = await rules.invitePerson(grace, { email: "linus@nak.test" }, clock.now());

    expect(removed).toEqual({ ok: true, value: expect.objectContaining({ isAdministrator: false }) });
    expect(invitedByGrace).toEqual({ ok: false, refusal: "NotAdministrator" });
  });

  it("refuses to remove it from the last Administrator", async () => {
    const admin = await givenAdministrator();

    const result = await rules.setAdministrator(admin, admin.id, false);

    expect(result).toEqual({ ok: false, refusal: "LastAdministrator" });
  });

  it("lets an Administrator step down when another Administrator exists", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test");
    await rules.setAdministrator(admin, grace.id, true);

    const result = await rules.setAdministrator(admin, admin.id, false);

    expect(result.ok).toBe(true);
  });

  it("refuses a person who does not exist", async () => {
    const admin = await givenAdministrator();

    expect(await rules.setAdministrator(admin, 9999, true)).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("deactivating a person", () => {
  it("stops them signing in but keeps their record", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test", "Grace Hopper");

    const result = await rules.deactivatePerson(admin, grace.id, clock.now());
    const signedIn = await rules.signIn(
      { email: "grace@nak.test", name: "Grace Hopper", emailVerified: true },
      clock.now(),
    );
    const people = await rules.listPeople(admin);

    expect(result).toEqual({ ok: true, value: expect.objectContaining({ status: "deactivated" }) });
    expect(signedIn).toEqual({ ok: false, refusal: "PersonDeactivated" });
    expect(people).toEqual({
      ok: true,
      value: expect.arrayContaining([
        expect.objectContaining({ email: "grace@nak.test", name: "Grace Hopper", status: "deactivated" }),
      ]),
    });
  });

  it("ends the sessions they already have", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test");
    const session = await givenSignedInUser(grace.id);
    expect((await rules.identify(session, clock.now())).ok).toBe(true);

    await rules.deactivatePerson(admin, grace.id, clock.now());

    expect(await rules.identify(session, clock.now())).toEqual({ ok: false, refusal: "PersonDeactivated" });
  });

  it("refuses to deactivate the last Administrator", async () => {
    const admin = await givenAdministrator();

    expect(await rules.deactivatePerson(admin, admin.id, clock.now())).toEqual({
      ok: false,
      refusal: "LastAdministrator",
    });
  });

  it("does not count a deactivated Administrator as one who is left", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test");
    await rules.setAdministrator(admin, grace.id, true);
    await rules.deactivatePerson(admin, grace.id, clock.now());

    const result = await rules.deactivatePerson(admin, admin.id, clock.now());

    expect(result).toEqual({ ok: false, refusal: "LastAdministrator" });
  });

  it("lets an Administrator deactivate themselves when another Administrator exists", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test");
    await rules.setAdministrator(admin, grace.id, true);

    expect((await rules.deactivatePerson(admin, admin.id, clock.now())).ok).toBe(true);
  });
});

describe("reactivating a person", () => {
  it("lets a deactivated person sign in again", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test");
    await rules.deactivatePerson(admin, grace.id, clock.now());

    const result = await rules.reactivatePerson(admin, grace.id);
    const signedIn = await rules.signIn(
      { email: "grace@nak.test", name: "Grace", emailVerified: true },
      clock.now(),
    );

    expect(result).toEqual({ ok: true, value: expect.objectContaining({ status: "active" }) });
    expect(signedIn.ok).toBe(true);
  });

  it("refuses a person who does not exist", async () => {
    const admin = await givenAdministrator();

    expect(await rules.reactivatePerson(admin, 9999)).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("people who are not Administrators", () => {
  const actions = {
    invite: (grace: Actor) => rules.invitePerson(grace, { email: "new@nak.test" }, clock.now()),
    cancel: (grace: Actor) => rules.cancelInvitation(grace, 1, clock.now()),
    grant: (grace: Actor, other: Actor) => rules.setAdministrator(grace, other.id, true),
    revoke: (grace: Actor, other: Actor) => rules.setAdministrator(grace, other.id, false),
    deactivate: (grace: Actor, other: Actor) => rules.deactivatePerson(grace, other.id, clock.now()),
    reactivate: (grace: Actor, other: Actor) => rules.reactivatePerson(grace, other.id),
    list: (grace: Actor) => rules.listPeople(grace),
  };

  it.each(Object.keys(actions) as (keyof typeof actions)[])("cannot %s", async (name) => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test");
    const other = await givenMember(admin, "linus@nak.test");

    const result = await actions[name](grace, other);

    expect(result).toEqual({ ok: false, refusal: "NotAdministrator" });
  });

  it("cannot act after being deactivated, even as a former Administrator", async () => {
    const admin = await givenAdministrator();
    const grace = await givenMember(admin, "grace@nak.test");
    await rules.setAdministrator(admin, grace.id, true);
    await rules.deactivatePerson(admin, grace.id, clock.now());

    expect(await rules.listPeople(grace)).toEqual({ ok: false, refusal: "NotAdministrator" });
  });
});

describe("who counts as an Administrator who is left", () => {
  it("does not count an invited person who has not signed in yet", async () => {
    const admin = await givenAdministrator();
    const invited = await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());
    if (!invited.ok) throw new Error("setup failed");
    await rules.setAdministrator(admin, invited.value.id, true);

    expect(await rules.setAdministrator(admin, admin.id, false)).toEqual({ ok: false, refusal: "LastAdministrator" });
    expect(await rules.deactivatePerson(admin, admin.id, clock.now())).toEqual({
      ok: false,
      refusal: "LastAdministrator",
    });
  });

  it("does not count a person whose invitation was cancelled", async () => {
    const admin = await givenAdministrator();
    const invited = await rules.invitePerson(admin, { email: "grace@nak.test" }, clock.now());
    if (!invited.ok) throw new Error("setup failed");
    await rules.setAdministrator(admin, invited.value.id, true);
    await rules.cancelInvitation(admin, invited.value.invitationId!, clock.now());

    expect(await rules.deactivatePerson(admin, admin.id, clock.now())).toEqual({
      ok: false,
      refusal: "LastAdministrator",
    });
  });
});

describe("two Administrators acting at the same moment", () => {
  it("lets only one of two simultaneous invitations for an address through", async () => {
    const admin = await givenAdministrator();
    const other = await givenMember(admin, "grace@nak.test");
    await rules.setAdministrator(admin, other.id, true);

    const results = await Promise.all([
      rules.invitePerson(admin, { email: "linus@nak.test" }, clock.now()),
      rules.invitePerson(other, { email: "linus@nak.test" }, clock.now()),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, refusal: "PersonAlreadyExists" }]);
  });

  it("keeps one Administrator when two step down at once", async () => {
    const admin = await givenAdministrator();
    const other = await givenMember(admin, "grace@nak.test");
    await rules.setAdministrator(admin, other.id, true);

    const results = await Promise.all([
      rules.setAdministrator(admin, admin.id, false),
      rules.setAdministrator(other, other.id, false),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, refusal: "LastAdministrator" }]);
  });
});
