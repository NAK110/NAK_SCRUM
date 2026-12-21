import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { db, firstAdminEmail, resetDatabase } from "./helpers";
import { startApp } from "./http";

let app: Awaited<ReturnType<typeof startApp>>;

beforeEach(async () => {
  await resetDatabase();
  app = await startApp({ NODE_ENV: "test", ENABLE_TEST_SIGN_IN: "true" });
});
afterEach(() => app.close());
afterAll(() => db.$disconnect());

async function givenSignedInAdministratorAndMember() {
  const adminCookie = await app.signInAs(firstAdminEmail, "Ada Admin");
  const invited = await app.request("/api/people/invitations", {
    method: "POST",
    cookie: adminCookie,
    body: { email: "grace@nak.test" },
  });
  const memberCookie = await app.signInAs("grace@nak.test", "Grace Hopper");
  return { adminCookie, memberCookie, memberId: invited.body.id as number };
}

describe("people routes", () => {
  it("refuses a person who is not signed in", async () => {
    const response = await app.request("/api/people");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ refusal: "NotSignedIn" });
  });

  it("refuses a signed-in person who is not an Administrator", async () => {
    const { memberCookie } = await givenSignedInAdministratorAndMember();

    const list = await app.request("/api/people", { cookie: memberCookie });
    const invite = await app.request("/api/people/invitations", {
      method: "POST",
      cookie: memberCookie,
      body: { email: "linus@nak.test" },
    });

    expect(list.status).toBe(403);
    expect(list.body).toEqual({ refusal: "NotAdministrator" });
    expect(invite.status).toBe(403);
  });

  it("lists people for an Administrator", async () => {
    const { adminCookie } = await givenSignedInAdministratorAndMember();

    const response = await app.request("/api/people", { cookie: adminCookie });

    expect(response.status).toBe(200);
    expect(response.body.people.map((person: { email: string }) => person.email)).toEqual([
      firstAdminEmail,
      "grace@nak.test",
    ]);
  });

  it("ends a person's session as soon as they are deactivated", async () => {
    const { adminCookie, memberCookie, memberId } = await givenSignedInAdministratorAndMember();
    expect((await app.request("/api/me", { cookie: memberCookie })).status).toBe(200);

    const deactivated = await app.request(`/api/people/${memberId}/deactivate`, {
      method: "POST",
      cookie: adminCookie,
      body: {},
    });
    const me = await app.request("/api/me", { cookie: memberCookie });
    const session = await app.request("/api/auth/get-session", { cookie: memberCookie });

    expect(deactivated.status).toBe(200);
    expect(me.status).toBe(401);
    expect(session.body).toBeNull();
  });

  it("answers 409 with the refusal when the last Administrator would be removed", async () => {
    const { adminCookie } = await givenSignedInAdministratorAndMember();
    const me = await app.request("/api/me", { cookie: adminCookie });

    const response = await app.request(`/api/people/${me.body.person.id}/administrator`, {
      method: "POST",
      cookie: adminCookie,
      body: { isAdministrator: false },
    });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ refusal: "LastAdministrator" });
  });
});
