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

async function givenSignedInPerson(adminCookie: string, email: string, name: string) {
  const invited = await app.request("/api/people/invitations", { method: "POST", cookie: adminCookie, body: { email } });
  const cookie = await app.signInAs(email, name);
  return { id: invited.body.id as number, cookie };
}

async function givenAssignedStory() {
  const adminCookie = await app.signInAs(firstAdminEmail, "Ada Admin");
  const owner = await givenSignedInPerson(adminCookie, "olga@nak.test", "Olga Owner");
  const master = await givenSignedInPerson(adminCookie, "sam@nak.test", "Sam Master");
  const dev = await givenSignedInPerson(adminCookie, "dev@nak.test", "Dev Member");
  const created = await app.request("/api/projects", {
    method: "POST",
    cookie: adminCookie,
    body: { name: "Nak", key: "NAK", productOwnerId: owner.id, scrumMasterId: master.id },
  });
  await app.request(`/api/projects/${created.body.id}/members`, { method: "POST", cookie: master.cookie, body: { personId: dev.id } });
  await app.request(`/api/projects/${created.body.id}/stories`, {
    method: "POST",
    cookie: owner.cookie,
    body: { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] },
  });
  await app.request("/api/work-items/NAK-1/assignee", { method: "POST", cookie: master.cookie, body: { assigneeId: dev.id } });
  return { owner, master, dev };
}

describe("Notification routes", () => {
  it("list the signed-in person's notifications with the unread count, and need a sign-in", async () => {
    const { dev, master } = await givenAssignedStory();

    const listed = await app.request("/api/notifications", { cookie: dev.cookie });
    const empty = await app.request("/api/notifications", { cookie: master.cookie });
    const signedOut = await app.request("/api/notifications");

    expect(listed.status).toBe(200);
    expect(listed.body).toMatchObject({
      unreadCount: 1,
      notifications: [{ kind: "assigned", actor: { name: "Sam Master" }, workItem: { key: "NAK-1", title: "Reset my password" }, sprint: null, read: false }],
    });
    expect(empty.body).toEqual({ unreadCount: 0, notifications: [] });
    expect(signedOut.status).toBe(401);
  });

  it("mark one as read, refuse someone else's, and mark all", async () => {
    const { dev, owner } = await givenAssignedStory();
    const id = (await app.request("/api/notifications", { cookie: dev.cookie })).body.notifications[0].id as number;

    const stranger = await app.request(`/api/notifications/${id}/read`, { method: "POST", cookie: owner.cookie, body: {} });
    const missing = await app.request("/api/notifications/abc/read", { method: "POST", cookie: dev.cookie, body: {} });
    const marked = await app.request(`/api/notifications/${id}/read`, { method: "POST", cookie: dev.cookie, body: {} });
    const all = await app.request("/api/notifications/read-all", { method: "POST", cookie: dev.cookie, body: {} });

    expect(stranger.status).toBe(404);
    expect(stranger.body).toEqual({ refusal: "NotFound" });
    expect(missing.status).toBe(404);
    expect(marked.body).toMatchObject({ unreadCount: 0, notifications: [{ id, read: true }] });
    expect(all.status).toBe(200);
    expect(all.body).toMatchObject({ unreadCount: 0 });
  });
});
