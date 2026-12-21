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

async function givenActiveSprint() {
  const adminCookie = await app.signInAs(firstAdminEmail, "Ada Admin");
  const owner = await givenSignedInPerson(adminCookie, "olga@nak.test", "Olga Owner");
  const master = await givenSignedInPerson(adminCookie, "sam@nak.test", "Sam Master");
  const dev = await givenSignedInPerson(adminCookie, "dev@nak.test", "Dev Member");
  const tester = await givenSignedInPerson(adminCookie, "tess@nak.test", "Tess Tester");
  const created = await app.request("/api/projects", {
    method: "POST",
    cookie: adminCookie,
    body: { name: "Nak", key: "NAK", productOwnerId: owner.id, scrumMasterId: master.id },
  });
  const projectId = created.body.id as number;
  for (const member of [dev, tester]) {
    await app.request(`/api/projects/${projectId}/members`, { method: "POST", cookie: master.cookie, body: { personId: member.id } });
  }
  await app.request(`/api/projects/${projectId}/stories`, {
    method: "POST",
    cookie: owner.cookie,
    body: { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] },
  });
  await app.request("/api/work-items/NAK-1/story-points", { method: "POST", cookie: master.cookie, body: { storyPoints: 5 } });
  const sprint = await app.request(`/api/projects/${projectId}/sprints`, {
    method: "POST",
    cookie: master.cookie,
    body: { name: "Sprint 1", goal: "Recover accounts", startDate: "2026-03-02" },
  });
  const sprintId = sprint.body.id as number;
  await app.request(`/api/sprints/${sprintId}/items`, { method: "POST", cookie: master.cookie, body: { key: "NAK-1" } });
  await app.request("/api/work-items/NAK-1/assignee", { method: "POST", cookie: master.cookie, body: { assigneeId: dev.id } });
  await app.request("/api/work-items/NAK-1/timeline", {
    method: "POST",
    cookie: master.cookie,
    body: { startDate: "2026-03-02", dueDate: "2026-03-06" },
  });
  await app.request(`/api/sprints/${sprintId}/start`, { method: "POST", cookie: master.cookie, body: {} });
  return { owner, master, dev, tester, projectId };
}

describe("acceptance routes", () => {
  async function givenStoryInReview() {
    const sprint = await givenActiveSprint();
    await app.request("/api/work-items/NAK-1/status", { method: "POST", cookie: sprint.dev.cookie, body: { status: "in_progress" } });
    await app.request("/api/work-items/NAK-1/status", { method: "POST", cookie: sprint.dev.cookie, body: { status: "in_review" } });
    return sprint;
  }

  it("accept a Story for the Product Owner and show who accepted it", async () => {
    const { owner, master } = await givenStoryInReview();

    const refused = await app.request("/api/work-items/NAK-1/accept", { method: "POST", cookie: master.cookie, body: {} });
    const accepted = await app.request("/api/work-items/nak-1/accept", { method: "POST", cookie: owner.cookie, body: {} });
    const again = await app.request("/api/work-items/NAK-1/accept", { method: "POST", cookie: owner.cookie, body: {} });

    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotProductOwner" });
    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({ status: "done", acceptance: { acceptedBy: { id: owner.id, name: "Olga Owner" } }, canAccept: false });
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ refusal: "ItemDone" });
  });

  it("send a Story back with a comment, and answer 409 to an empty comment and 400 to a missing one", async () => {
    const { owner, dev } = await givenStoryInReview();

    const empty = await app.request("/api/work-items/NAK-1/send-back", { method: "POST", cookie: owner.cookie, body: { body: " ", mentionIds: [] } });
    const missing = await app.request("/api/work-items/NAK-1/send-back", { method: "POST", cookie: owner.cookie, body: {} });
    const sent = await app.request("/api/work-items/NAK-1/send-back", { method: "POST", cookie: owner.cookie, body: { body: "Link must expire", mentionIds: [] } });
    const comments = await app.request("/api/work-items/NAK-1/comments", { cookie: dev.cookie });

    expect(empty.status).toBe(409);
    expect(empty.body).toEqual({ refusal: "InvalidComment" });
    expect(missing.status).toBe(400);
    expect(sent.body).toMatchObject({ status: "in_progress", acceptance: null });
    expect(comments.body).toMatchObject({ comments: [{ body: "Link must expire", author: { id: owner.id } }] });
  });

  it("list the Stories and Bugs waiting in In Review for the Product Owner", async () => {
    const { owner, master } = await givenStoryInReview();

    const own = await app.request("/api/awaiting-acceptance", { cookie: owner.cookie });
    const other = await app.request("/api/awaiting-acceptance", { cookie: master.cookie });
    const anonymous = await app.request("/api/awaiting-acceptance");

    expect(own.status).toBe(200);
    expect(own.body).toMatchObject({ items: [{ key: "NAK-1", type: "story", project: { key: "NAK" }, sprint: { name: "Sprint 1" } }] });
    expect(other.body).toEqual({ items: [] });
    expect(anonymous.status).toBe(401);
  });
});
