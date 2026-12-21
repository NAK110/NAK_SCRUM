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
  const sprintId = sprint.body.id as number;
  await app.request(`/api/sprints/${sprintId}/items`, { method: "POST", cookie: master.cookie, body: { key: "NAK-1" } });
  await app.request("/api/work-items/NAK-1/assignee", { method: "POST", cookie: master.cookie, body: { assigneeId: dev.id } });
  await app.request("/api/work-items/NAK-1/timeline", { method: "POST", cookie: master.cookie, body: { startDate: "2026-03-02", dueDate: "2026-03-06" } });
  await app.request(`/api/sprints/${sprintId}/start`, { method: "POST", cookie: master.cookie, body: {} });
  return { owner, master, dev, projectId, sprintId };
}

describe("closing a Sprint over HTTP", () => {
  it("closes the Sprint for the Scrum Master, sends the item to the Backlog, and shows the closed Sprint to every member", async () => {
    const { master, dev, projectId, sprintId } = await givenActiveSprint();

    const closed = await app.request(`/api/sprints/${sprintId}/close`, {
      method: "POST",
      cookie: master.cookie,
      body: { destinations: [{ key: "nak-1", sprintId: null }] },
    });
    const listed = await app.request(`/api/projects/${projectId}/sprints`, { cookie: dev.cookie });

    expect(closed.status).toBe(200);
    expect(closed.body).toMatchObject({ state: "closed", closing: { acceptedStoryPoints: 0, unfinished: [{ key: "NAK-1", destination: "backlog" }] } });
    expect(listed.body.sprints[0]).toMatchObject({ state: "closed", goal: "Recover accounts" });
  });

  it("names the items without a destination, and refuses everyone but the Scrum Master", async () => {
    const { owner, master, dev, sprintId } = await givenActiveSprint();

    const missing = await app.request(`/api/sprints/${sprintId}/close`, { method: "POST", cookie: master.cookie, body: { destinations: [] } });
    const byDev = await app.request(`/api/sprints/${sprintId}/close`, { method: "POST", cookie: dev.cookie, body: { destinations: [] } });
    const byOwner = await app.request(`/api/sprints/${sprintId}/close`, { method: "POST", cookie: owner.cookie, body: { destinations: [] } });
    const invalid = await app.request(`/api/sprints/${sprintId}/close`, { method: "POST", cookie: master.cookie, body: {} });

    expect(missing.status).toBe(409);
    expect(missing.body).toEqual({ refusal: "DestinationsMissing", unplaced: [{ key: "NAK-1", title: "Reset my password" }] });
    expect(byDev.status).toBe(403);
    expect(byOwner.status).toBe(403);
    expect(invalid.status).toBe(400);
  });
});
