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

describe("Blocked routes", () => {
  it("mark the item with a reason for its Assignee, and refuse a blank reason, a second mark, and anyone else", async () => {
    const { dev, tester } = await givenActiveSprint();

    const blank = await app.request("/api/work-items/NAK-1/blocked", { method: "POST", cookie: dev.cookie, body: { reason: " " } });
    const malformed = await app.request("/api/work-items/NAK-1/blocked", { method: "POST", cookie: dev.cookie, body: {} });
    const stranger = await app.request("/api/work-items/NAK-1/blocked", { method: "POST", cookie: tester.cookie, body: { reason: "No access" } });
    const marked = await app.request("/api/work-items/nak-1/blocked", { method: "POST", cookie: dev.cookie, body: { reason: "No access" } });
    const again = await app.request("/api/work-items/NAK-1/blocked", { method: "POST", cookie: dev.cookie, body: { reason: "Still no access" } });

    expect(blank.status).toBe(409);
    expect(blank.body).toEqual({ refusal: "BlockedReasonRequired" });
    expect(malformed.status).toBe(400);
    expect(stranger.status).toBe(403);
    expect(stranger.body).toEqual({ refusal: "NotAssigneeOrScrumMaster" });
    expect(marked.status).toBe(200);
    expect(marked.body).toMatchObject({ key: "NAK-1", status: "to_do", blockedReason: "No access", canSetBlocked: true });
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ refusal: "ItemAlreadyBlocked" });
  });

  it("remove the mark for the Scrum Master, and show it on the Board and in My Work while it is set", async () => {
    const { master, dev, owner, projectId } = await givenActiveSprint();
    await app.request("/api/work-items/NAK-1/blocked", { method: "POST", cookie: dev.cookie, body: { reason: "No access" } });

    const board = await app.request(`/api/projects/${projectId}/board`, { cookie: owner.cookie });
    const myWork = await app.request("/api/my-work", { cookie: dev.cookie });
    const removed = await app.request("/api/work-items/NAK-1/unblocked", { method: "POST", cookie: master.cookie, body: {} });
    const afterwards = await app.request("/api/my-work", { cookie: dev.cookie });

    expect(board.body).toMatchObject({ cards: [{ key: "NAK-1", status: "to_do", blockedReason: "No access" }] });
    expect(myWork.status).toBe(200);
    expect(myWork.body).toMatchObject({ items: [{ key: "NAK-1", dueDate: "2026-03-06", overdue: true, blockedReason: "No access" }] });
    expect(removed.body).toMatchObject({ key: "NAK-1", blockedReason: null });
    expect(afterwards.body).toMatchObject({ items: [{ key: "NAK-1", blockedReason: null }] });
  });

  it("answer My Work with an empty list for a person with no work, and 401 when signed out", async () => {
    const { tester } = await givenActiveSprint();

    expect((await app.request("/api/my-work", { cookie: tester.cookie })).body).toEqual({ items: [] });
    expect((await app.request("/api/my-work")).status).toBe(401);
  });
});
