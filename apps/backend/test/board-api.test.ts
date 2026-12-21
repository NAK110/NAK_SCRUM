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

describe("Board routes", () => {
  it("show the active Sprint to a member, filtered by person when asked", async () => {
    const { owner, dev, tester, projectId } = await givenActiveSprint();

    const everyone = await app.request(`/api/projects/${projectId}/board`, { cookie: owner.cookie });
    const justTess = await app.request(`/api/projects/${projectId}/board?assigneeId=${tester.id}`, { cookie: owner.cookie });
    const malformed = await app.request(`/api/projects/${projectId}/board?assigneeId=nobody`, { cookie: owner.cookie });

    expect(everyone.status).toBe(200);
    expect(everyone.body).toMatchObject({
      sprint: { name: "Sprint 1" },
      people: [{ id: dev.id, name: "Dev Member" }],
      cards: [{ key: "NAK-1", status: "to_do", type: "story", storyPoints: 5, dueDate: "2026-03-06", canMove: false }],
    });
    expect(justTess.body).toMatchObject({ people: [{ id: dev.id }], cards: [] });
    expect(malformed.status).toBe(400);
  });

  it("move a card for its Assignee, answer 403 to anyone else, and 409 to the Done a Story can't take", async () => {
    const { dev, tester, projectId } = await givenActiveSprint();

    const refused = await app.request("/api/work-items/NAK-1/status", { method: "POST", cookie: tester.cookie, body: { status: "in_progress" } });
    const moved = await app.request("/api/work-items/nak-1/status", { method: "POST", cookie: dev.cookie, body: { status: "in_progress" } });
    const done = await app.request("/api/work-items/NAK-1/status", { method: "POST", cookie: dev.cookie, body: { status: "done" } });
    const malformed = await app.request("/api/work-items/NAK-1/status", { method: "POST", cookie: dev.cookie, body: { status: "blocked" } });
    const board = await app.request(`/api/projects/${projectId}/board`, { cookie: dev.cookie });

    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotAssigneeOrScrumMaster" });
    expect(moved.body).toMatchObject({ key: "NAK-1", status: "in_progress", canMove: true });
    expect(done.status).toBe(409);
    expect(done.body).toEqual({ refusal: "AcceptanceRequired" });
    expect(malformed.status).toBe(400);
    expect(board.body).toMatchObject({ cards: [{ key: "NAK-1", status: "in_progress" }] });
  });

  it("list the open Tasks when a Story can't enter In Review", async () => {
    const { master, dev } = await givenActiveSprint();
    await app.request("/api/work-items/NAK-1/tasks", { method: "POST", cookie: master.cookie, body: { title: "Send the link", description: "" } });

    const refused = await app.request("/api/work-items/NAK-1/status", { method: "POST", cookie: dev.cookie, body: { status: "in_review" } });

    expect(refused.status).toBe(409);
    expect(refused.body).toEqual({ refusal: "StoryHasOpenTasks", openTasks: [{ key: "NAK-2", title: "Send the link" }] });
  });
});
