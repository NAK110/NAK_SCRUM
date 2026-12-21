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

describe("Sprint routes", () => {
  it("lets the Scrum Master plan a Sprint and fill it, and shows it with its total to a Team Member", async () => {
    const { owner, master, dev, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/stories`, {
      method: "POST",
      cookie: owner.cookie,
      body: { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] },
    });
    await app.request("/api/work-items/NAK-1/story-points", { method: "POST", cookie: master.cookie, body: { storyPoints: 8 } });

    const created = await app.request(`/api/projects/${projectId}/sprints`, { method: "POST", cookie: master.cookie, body: sprint });
    const added = await app.request(`/api/sprints/${created.body.id}/items`, { method: "POST", cookie: master.cookie, body: { key: "nak-1" } });
    const listed = await app.request(`/api/projects/${projectId}/sprints`, { cookie: dev.cookie });
    const backlog = await app.request(`/api/projects/${projectId}/backlog`, { cookie: dev.cookie });

    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ state: "planned", startDate: "2026-03-02", endDate: "2026-03-15", totalStoryPoints: 0 });
    expect(added.body).toMatchObject({ totalStoryPoints: 8, items: [{ key: "NAK-1" }] });
    expect(listed.body).toMatchObject({ canPlan: false, sprints: [{ name: "Sprint 1", totalStoryPoints: 8 }] });
    expect(backlog.body.items).toEqual([]);

    const removed = await app.request(`/api/sprints/${created.body.id}/items/remove`, { method: "POST", cookie: master.cookie, body: { key: "NAK-1" } });
    expect(removed.body).toMatchObject({ totalStoryPoints: 0, items: [] });
  });

  it("edits a planned Sprint", async () => {
    const { master, projectId } = await givenProject();
    const created = await app.request(`/api/projects/${projectId}/sprints`, { method: "POST", cookie: master.cookie, body: sprint });

    const edited = await app.request(`/api/sprints/${created.body.id}/edit`, {
      method: "POST",
      cookie: master.cookie,
      body: { ...sprint, name: "Renamed", startDate: "2026-03-09" },
    });

    expect(edited.body).toMatchObject({ name: "Renamed", startDate: "2026-03-09", endDate: "2026-03-22" });
  });

  it("answers 403 to a Team Member, 409 with what is missing to an item that isn't Ready, and 400 to a bad date", async () => {
    const { owner, master, dev, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/stories`, {
      method: "POST",
      cookie: owner.cookie,
      body: { title: "Bare", description: "", acceptanceCriteria: [] },
    });

    const refused = await app.request(`/api/projects/${projectId}/sprints`, { method: "POST", cookie: dev.cookie, body: sprint });
    const created = await app.request(`/api/projects/${projectId}/sprints`, { method: "POST", cookie: master.cookie, body: sprint });
    const notReady = await app.request(`/api/sprints/${created.body.id}/items`, { method: "POST", cookie: master.cookie, body: { key: "NAK-1" } });
    const badDate = await app.request(`/api/projects/${projectId}/sprints`, { method: "POST", cookie: master.cookie, body: { ...sprint, startDate: "2026-02-30" } });
    const missingSprint = await app.request("/api/sprints/9999/items", { method: "POST", cookie: master.cookie, body: { key: "NAK-1" } });

    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotScrumMaster" });
    expect(notReady.status).toBe(409);
    expect(notReady.body).toEqual({ refusal: "ItemNotReady", missing: ["description", "acceptance_criteria", "story_points"] });
    expect(badDate.status).toBe(400);
    expect(missingSprint.status).toBe(404);
  });
});
