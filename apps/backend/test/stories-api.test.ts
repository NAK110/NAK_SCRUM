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
    expect(backlog.body).toEqual({ canWrite: true, stories: [{ key: "NAK-1", title: "Reset my password" }] });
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
});
