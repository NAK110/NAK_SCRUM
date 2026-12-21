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
  await app.request(`/api/projects/${created.body.id}/members`, {
    method: "POST",
    cookie: master.cookie,
    body: { personId: dev.id },
  });
  return { owner, master, dev, projectId: created.body.id as number };
}

const content = { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] };

describe("Story routes", () => {
  it("lets the Product Owner create a Story that appears in the Backlog and opens by its key", async () => {
    const { owner, projectId } = await givenProject();

    const created = await app.request(`/api/projects/${projectId}/stories`, {
      method: "POST",
      cookie: owner.cookie,
      body: content,
    });
    const backlog = await app.request(`/api/projects/${projectId}/backlog`, { cookie: owner.cookie });
    const opened = await app.request("/api/work-items/NAK-1", { cookie: owner.cookie });

    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ key: "NAK-1", ...content });
    expect(backlog.body).toEqual({
      canWrite: true,
      canReportBug: true,
      canRank: true,
      items: [expect.objectContaining({ key: "NAK-1", title: "Reset my password", type: "story" })],
      epics: [],
    });
    expect(opened.body.history).toHaveLength(1);
  });

  it("finds a Story when its key is typed in lower case", async () => {
    const { owner, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/stories`, { method: "POST", cookie: owner.cookie, body: content });

    const opened = await app.request("/api/work-items/nak-1", { cookie: owner.cookie });

    expect(opened.body).toMatchObject({ key: "NAK-1" });
  });

  it("answers 400 for a Story without a title", async () => {
    const { owner, projectId } = await givenProject();

    const response = await app.request(`/api/projects/${projectId}/stories`, {
      method: "POST",
      cookie: owner.cookie,
      body: { ...content, title: "   " },
    });

    expect(response.status).toBe(400);
  });

  it("answers 403 to a Team Member who writes a Story and still lets them read it", async () => {
    const { owner, dev, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/stories`, { method: "POST", cookie: owner.cookie, body: content });

    const created = await app.request(`/api/projects/${projectId}/stories`, {
      method: "POST",
      cookie: dev.cookie,
      body: content,
    });
    const opened = await app.request("/api/work-items/NAK-1", { cookie: dev.cookie });

    expect(created.status).toBe(403);
    expect(created.body).toEqual({ refusal: "NotProductOwnerOrScrumMaster" });
    expect(opened.body).toMatchObject({ key: "NAK-1", canEdit: false });
  });

  it("answers 404 for a key that no Story has and 401 to someone who is not signed in", async () => {
    const { owner } = await givenProject();

    const missing = await app.request("/api/work-items/NAK-9", { cookie: owner.cookie });
    const anonymous = await app.request("/api/work-items/NAK-1");

    expect(missing.status).toBe(404);
    expect(anonymous.status).toBe(401);
  });

  it("edits a Story, and answers 409 to a save of an outdated version", async () => {
    const { owner, master, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/stories`, { method: "POST", cookie: owner.cookie, body: content });

    const edited = await app.request("/api/work-items/NAK-1/edit", {
      method: "POST",
      cookie: owner.cookie,
      body: { ...content, title: "Mine", version: 1 },
    });
    const outdated = await app.request("/api/work-items/NAK-1/edit", {
      method: "POST",
      cookie: master.cookie,
      body: { ...content, title: "Theirs", version: 1 },
    });

    expect(edited.body).toMatchObject({ title: "Mine", version: 2 });
    expect(outdated.status).toBe(409);
    expect(outdated.body).toEqual({ refusal: "OutdatedVersion" });
  });

  it("lets the Scrum Master split a Story into a Task that opens by its key, and refuses the Product Owner", async () => {
    const { owner, master, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/stories`, { method: "POST", cookie: owner.cookie, body: content });
    const task = { title: "Write the email", description: "" };

    const created = await app.request("/api/work-items/NAK-1/tasks", { method: "POST", cookie: master.cookie, body: task });
    const refused = await app.request("/api/work-items/NAK-1/tasks", { method: "POST", cookie: owner.cookie, body: task });
    const opened = await app.request("/api/work-items/NAK-2", { cookie: owner.cookie });
    const story = await app.request("/api/work-items/NAK-1", { cookie: owner.cookie });

    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ type: "task", key: "NAK-2", story: { key: "NAK-1" } });
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotScrumMasterOrTeamMember" });
    expect(opened.body).toMatchObject({ type: "task", key: "NAK-2", canEdit: false });
    expect(story.body.tasks).toEqual([{ key: "NAK-2", title: "Write the email", status: "to_do", assignee: null, timeline: null }]);
  });

  it("edits a Task, and answers 400 to a Task without a title", async () => {
    const { owner, dev, projectId } = await givenProject();
    await app.request(`/api/projects/${projectId}/stories`, { method: "POST", cookie: owner.cookie, body: content });
    await app.request("/api/work-items/NAK-1/tasks", {
      method: "POST",
      cookie: dev.cookie,
      body: { title: "Write the email", description: "" },
    });

    const edited = await app.request("/api/work-items/NAK-2/edit-task", {
      method: "POST",
      cookie: dev.cookie,
      body: { title: "Write the reset email", description: "", version: 1 },
    });
    const blank = await app.request("/api/work-items/NAK-2/tasks", {
      method: "POST",
      cookie: dev.cookie,
      body: { title: " ", description: "" },
    });

    expect(edited.body).toMatchObject({ title: "Write the reset email", version: 2 });
    expect(blank.status).toBe(400);
  });
});
