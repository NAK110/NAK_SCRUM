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

async function givenSprintWithStory() {
  const adminCookie = await app.signInAs(firstAdminEmail, "Ada Admin");
  const owner = await givenSignedInPerson(adminCookie, "olga@nak.test", "Olga Owner");
  const master = await givenSignedInPerson(adminCookie, "sam@nak.test", "Sam Master");
  const dev = await givenSignedInPerson(adminCookie, "dev@nak.test", "Dev Member");
  const created = await app.request("/api/projects", {
    method: "POST",
    cookie: adminCookie,
    body: { name: "Nak", key: "NAK", productOwnerId: owner.id, scrumMasterId: master.id },
  });
  const projectId = created.body.id as number;
  await app.request(`/api/projects/${projectId}/members`, { method: "POST", cookie: master.cookie, body: { personId: dev.id } });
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
  await app.request(`/api/sprints/${sprint.body.id}/items`, { method: "POST", cookie: master.cookie, body: { key: "NAK-1" } });
  return { owner, master, dev, sprintId: sprint.body.id as number };
}

describe("assignment routes", () => {
  it("assign a Story, set its Timeline, and start the Sprint", async () => {
    const { master, dev, sprintId } = await givenSprintWithStory();

    const refused = await app.request(`/api/sprints/${sprintId}/start`, { method: "POST", cookie: master.cookie, body: {} });
    const assigned = await app.request("/api/work-items/nak-1/assignee", { method: "POST", cookie: master.cookie, body: { assigneeId: dev.id } });
    const timed = await app.request("/api/work-items/NAK-1/timeline", {
      method: "POST",
      cookie: master.cookie,
      body: { startDate: "2026-03-02", dueDate: "2026-03-06" },
    });
    const started = await app.request(`/api/sprints/${sprintId}/start`, { method: "POST", cookie: master.cookie, body: {} });

    expect(refused.status).toBe(409);
    expect(refused.body).toEqual({
      refusal: "SprintItemsIncomplete",
      incomplete: [{ key: "NAK-1", title: "Reset my password", missing: ["assignee", "timeline"] }],
    });
    expect(assigned.body).toMatchObject({ assignee: { id: dev.id, name: "Dev Member" }, canAssign: true });
    expect(timed.body).toMatchObject({ timeline: { startDate: "2026-03-02", dueDate: "2026-03-06" } });
    expect(started.body).toMatchObject({
      state: "active",
      items: [{ key: "NAK-1", assignee: { id: dev.id }, timeline: { startDate: "2026-03-02", dueDate: "2026-03-06" } }],
    });
  });

  it("answers 403 to a Team Member, 409 to a Timeline outside the Sprint, and 400 to a malformed date", async () => {
    const { dev, master } = await givenSprintWithStory();

    const asDev = await app.request("/api/work-items/NAK-1/assignee", { method: "POST", cookie: dev.cookie, body: { assigneeId: dev.id } });
    const outside = await app.request("/api/work-items/NAK-1/timeline", {
      method: "POST",
      cookie: master.cookie,
      body: { startDate: "2026-02-20", dueDate: "2026-03-06" },
    });
    const malformed = await app.request("/api/work-items/NAK-1/timeline", {
      method: "POST",
      cookie: master.cookie,
      body: { startDate: "next week", dueDate: "2026-03-06" },
    });

    expect(asDev.status).toBe(403);
    expect(asDev.body).toEqual({ refusal: "NotScrumMaster" });
    expect(outside.status).toBe(409);
    expect(outside.body).toEqual({ refusal: "TimelineOutsideSprint" });
    expect(malformed.status).toBe(400);
  });
});
