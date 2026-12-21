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

async function givenProject() {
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
  return { owner, master, dev, projectId: created.body.id as number };
}

const sprint = { name: "Sprint 1", goal: "Let people recover accounts", startDate: "2026-03-02" };
const week = { startDate: "2026-03-09", dueDate: "2026-03-13" };

async function givenActiveSprint() {
  const people = await givenProject();
  const { owner, master, dev, projectId } = people;
  for (const title of ["Reset my password", "Change my email"]) {
    await app.request(`/api/projects/${projectId}/stories`, {
      method: "POST",
      cookie: owner.cookie,
      body: { title, description: "As a user...", acceptanceCriteria: ["It works"] },
    });
  }
  for (const key of ["NAK-1", "NAK-2"]) {
    await app.request(`/api/work-items/${key}/story-points`, { method: "POST", cookie: master.cookie, body: { storyPoints: 5 } });
  }
  const created = await app.request(`/api/projects/${projectId}/sprints`, { method: "POST", cookie: master.cookie, body: sprint });
  const sprintId = created.body.id as number;
  await app.request(`/api/sprints/${sprintId}/items`, { method: "POST", cookie: master.cookie, body: { key: "NAK-1" } });
  await app.request("/api/work-items/NAK-1/assignee", { method: "POST", cookie: master.cookie, body: { assigneeId: dev.id } });
  await app.request("/api/work-items/NAK-1/timeline", { method: "POST", cookie: master.cookie, body: { startDate: "2026-03-02", dueDate: "2026-03-06" } });
  await app.request(`/api/sprints/${sprintId}/start`, { method: "POST", cookie: master.cookie, body: {} });
  return { ...people, sprintId };
}

describe("changing an active Sprint over HTTP", () => {
  it("adds an item with its Assignee and Timeline, then takes it out again", async () => {
    const { master, dev, sprintId } = await givenActiveSprint();

    const refused = await app.request(`/api/sprints/${sprintId}/items`, { method: "POST", cookie: master.cookie, body: { key: "NAK-2" } });
    const added = await app.request(`/api/sprints/${sprintId}/items`, {
      method: "POST",
      cookie: master.cookie,
      body: { key: "nak-2", assigneeId: dev.id, timeline: week },
    });
    const removed = await app.request(`/api/sprints/${sprintId}/items/remove`, { method: "POST", cookie: master.cookie, body: { key: "NAK-2" } });
    const shown = await app.request("/api/work-items/NAK-2", { cookie: dev.cookie });

    expect(refused.status).toBe(409);
    expect(refused.body).toEqual({ refusal: "AssignmentRequired", incomplete: [{ key: "NAK-2", title: "Change my email", missing: ["assignee", "timeline"] }] });
    expect(added.body).toMatchObject({ totalStoryPoints: 10, items: [{ key: "NAK-1" }, { key: "NAK-2", assignee: { id: dev.id }, timeline: week }] });
    expect(removed.body).toMatchObject({ totalStoryPoints: 5, items: [{ key: "NAK-1" }] });
    expect(shown.body).toMatchObject({ sprint: null, timeline: null });
    expect(shown.body.history.map((entry: { kind: string }) => entry.kind)).toEqual(
      expect.arrayContaining(["scope_added", "scope_removed"]),
    );
  });

  it("lists open items of a deactivated person for the Scrum Master only", async () => {
    const { master, dev, owner, projectId } = await givenActiveSprint();
    const adminCookie = await app.signInAs(firstAdminEmail, "Ada Admin");
    await app.request(`/api/people/${dev.id}/deactivate`, { method: "POST", cookie: adminCookie, body: {} });

    const listed = await app.request(`/api/projects/${projectId}/orphaned-work`, { cookie: master.cookie });
    const refused = await app.request(`/api/projects/${projectId}/orphaned-work`, { cookie: owner.cookie });

    expect(listed.status).toBe(200);
    expect(listed.body).toEqual({
      items: [
        expect.objectContaining({ key: "NAK-1", reason: "deactivated", assignee: { id: dev.id, name: "Dev Member" }, sprint: expect.objectContaining({ name: "Sprint 1" }) }),
      ],
    });
    expect(refused.status).toBe(403);
  });
});
