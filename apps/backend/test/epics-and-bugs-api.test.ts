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
  const tester = await givenSignedInPerson(adminCookie, "tess@nak.test", "Tess Tester");
  const created = await app.request("/api/projects", {
    method: "POST",
    cookie: adminCookie,
    body: { name: "Nak", key: "NAK", productOwnerId: owner.id, scrumMasterId: master.id },
  });
  for (const member of [dev, tester]) {
    await app.request(`/api/projects/${created.body.id}/members`, {
      method: "POST",
      cookie: master.cookie,
      body: { personId: member.id },
    });
  }
  return { owner, master, dev, tester, projectId: created.body.id as number };
}

const epic = { title: "Account recovery", description: "Getting back in." };
const bug = { title: "Sign in does nothing", description: "On Safari.", stepsToReproduce: "Click Sign in" };

describe("Epic routes", () => {
  it("lets the Product Owner create an Epic, put a Story in it, and open the Epic to see the Story", async () => {
    const { owner, projectId } = await givenProject();

    const created = await app.request(`/api/projects/${projectId}/epics`, { method: "POST", cookie: owner.cookie, body: epic });
    const story = await app.request(`/api/projects/${projectId}/stories`, {
      method: "POST",
      cookie: owner.cookie,
      body: { title: "Reset my password", description: "", acceptanceCriteria: [], epicKey: "nak-1" },
    });
    const opened = await app.request("/api/work-items/NAK-1", { cookie: owner.cookie });
    const backlog = await app.request(`/api/projects/${projectId}/backlog`, { cookie: owner.cookie });

    expect(created.body).toMatchObject({ type: "epic", key: "NAK-1", ...epic });
    expect(story.body).toMatchObject({ epic: { key: "NAK-1" } });
    expect(opened.body).toMatchObject({ type: "epic", stories: [{ key: "NAK-2", title: "Reset my password" }] });
    expect(backlog.body).toMatchObject({ epics: [{ key: "NAK-1" }], items: [{ key: "NAK-2", type: "story" }] });
  });

  it("answers 403 to a Team Member and 400 to an Epic without a title", async () => {
    const { owner, dev, projectId } = await givenProject();

    const refused = await app.request(`/api/projects/${projectId}/epics`, { method: "POST", cookie: dev.cookie, body: epic });
    const invalid = await app.request(`/api/projects/${projectId}/epics`, { method: "POST", cookie: owner.cookie, body: { ...epic, title: " " } });

    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotProductOwnerOrScrumMaster" });
    expect(invalid.status).toBe(400);
  });

  it("edits an Epic and answers 409 to an outdated version and 404 to a Story's key", async () => {
    const { owner, master, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/epics`, { method: "POST", cookie: owner.cookie, body: epic });
    await app.request(`/api/projects/${projectId}/stories`, {
      method: "POST",
      cookie: owner.cookie,
      body: { title: "S", description: "", acceptanceCriteria: [] },
    });

    const edited = await app.request("/api/work-items/NAK-1/edit-epic", { method: "POST", cookie: owner.cookie, body: { ...epic, title: "Mine", version: 1 } });
    const outdated = await app.request("/api/work-items/NAK-1/edit-epic", { method: "POST", cookie: master.cookie, body: { ...epic, title: "Theirs", version: 1 } });
    const wrongType = await app.request("/api/work-items/NAK-2/edit-epic", { method: "POST", cookie: owner.cookie, body: { ...epic, version: 1 } });

    expect(edited.body).toMatchObject({ title: "Mine", version: 2 });
    expect(outdated.status).toBe(409);
    expect(outdated.body).toEqual({ refusal: "OutdatedVersion" });
    expect(wrongType.status).toBe(404);
  });
});

describe("Bug routes", () => {
  it("lets a Team Member report a Bug that appears in the Backlog and opens by its key", async () => {
    const { dev, projectId } = await givenProject();

    const created = await app.request(`/api/projects/${projectId}/bugs`, { method: "POST", cookie: dev.cookie, body: bug });
    const backlog = await app.request(`/api/projects/${projectId}/backlog`, { cookie: dev.cookie });
    const opened = await app.request("/api/work-items/NAK-1", { cookie: dev.cookie });

    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ type: "bug", key: "NAK-1", priority: null, ...bug });
    expect(backlog.body).toMatchObject({ canReportBug: true, items: [{ key: "NAK-1", type: "bug" }] });
    expect(opened.body.history).toHaveLength(1);
  });

  it("answers 403 to a Team Member who sets a Priority and lets the Product Owner set it", async () => {
    const { owner, dev, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/bugs`, { method: "POST", cookie: dev.cookie, body: bug });

    const refused = await app.request("/api/work-items/NAK-1/edit-bug", { method: "POST", cookie: dev.cookie, body: { ...bug, priority: "high", version: 1 } });
    const allowed = await app.request("/api/work-items/NAK-1/edit-bug", { method: "POST", cookie: owner.cookie, body: { ...bug, priority: "high", version: 1 } });

    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotProductOwnerOrScrumMaster" });
    expect(allowed.body).toMatchObject({ priority: "high", version: 2 });
  });

  it("answers 403 to a Team Member who did not report the Bug and 400 to an unknown Priority", async () => {
    const { owner, dev, tester, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/bugs`, { method: "POST", cookie: dev.cookie, body: bug });

    const refused = await app.request("/api/work-items/NAK-1/edit-bug", { method: "POST", cookie: tester.cookie, body: { ...bug, version: 1 } });
    const invalid = await app.request("/api/work-items/NAK-1/edit-bug", { method: "POST", cookie: owner.cookie, body: { ...bug, priority: "urgent", version: 1 } });

    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotBugReporterProductOwnerOrScrumMaster" });
    expect(invalid.status).toBe(400);
  });
});

describe("archive route", () => {
  it("lets the Product Owner archive a Bug, which then opens as Archived and leaves the Backlog", async () => {
    const { owner, dev, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/bugs`, { method: "POST", cookie: dev.cookie, body: bug });

    const archived = await app.request("/api/work-items/NAK-1/archive", { method: "POST", cookie: owner.cookie, body: {} });
    const opened = await app.request("/api/work-items/NAK-1", { cookie: dev.cookie });
    const backlog = await app.request(`/api/projects/${projectId}/backlog`, { cookie: dev.cookie });

    expect(archived).toMatchObject({ status: 200, body: { type: "bug", archived: true, canEdit: false } });
    expect(opened.body).toMatchObject({ archived: true, canArchive: false });
    expect(backlog.body).toMatchObject({ items: [] });
  });

  it("answers 403 to a Team Member and 409 to a second archive", async () => {
    const { owner, dev, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/bugs`, { method: "POST", cookie: dev.cookie, body: bug });

    const byDev = await app.request("/api/work-items/NAK-1/archive", { method: "POST", cookie: dev.cookie, body: {} });
    await app.request("/api/work-items/NAK-1/archive", { method: "POST", cookie: owner.cookie, body: {} });
    const again = await app.request("/api/work-items/NAK-1/archive", { method: "POST", cookie: owner.cookie, body: {} });

    expect(byDev).toMatchObject({ status: 403, body: { refusal: "NotProductOwnerOrScrumMaster" } });
    expect(again).toMatchObject({ status: 409, body: { refusal: "ItemArchived" } });
  });
});
