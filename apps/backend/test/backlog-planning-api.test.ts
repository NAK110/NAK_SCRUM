import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { storyContent } from "./fixtures";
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

const bug = { title: "Sign in does nothing", description: "On Safari.", stepsToReproduce: "Click Sign in" };

async function givenBacklog() {
  const people = await givenProject();
  const { owner, projectId } = people;
  await app.request(`/api/projects/${projectId}/epics`, { method: "POST", cookie: owner.cookie, body: { title: "Accounts", description: "" } });
  await app.request(`/api/projects/${projectId}/stories`, { method: "POST", cookie: owner.cookie, body: { ...storyContent, epicKey: "NAK-1" } });
  await app.request(`/api/projects/${projectId}/stories`, { method: "POST", cookie: owner.cookie, body: storyContent });
  await app.request(`/api/projects/${projectId}/bugs`, { method: "POST", cookie: owner.cookie, body: bug });
  return people;
}

describe("Story Points route", () => {
  it("lets the Scrum Master estimate a Story, and answers 403 to the Product Owner", async () => {
    const { owner, master } = await givenBacklog();

    const set = await app.request("/api/work-items/NAK-2/story-points", { method: "POST", cookie: master.cookie, body: { storyPoints: 5 } });
    const refused = await app.request("/api/work-items/NAK-2/story-points", { method: "POST", cookie: owner.cookie, body: { storyPoints: 8 } });
    const epic = await app.request("/api/work-items/NAK-1", { cookie: owner.cookie });

    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({ type: "story", key: "NAK-2", storyPoints: 5 });
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotScrumMaster" });
    expect(epic.body).toMatchObject({ type: "epic", storyPoints: 5 });
  });

  it("answers 400 to a value outside the scale and 409 to an Epic", async () => {
    const { master } = await givenBacklog();

    const four = await app.request("/api/work-items/NAK-2/story-points", { method: "POST", cookie: master.cookie, body: { storyPoints: 4 } });
    const epic = await app.request("/api/work-items/NAK-1/story-points", { method: "POST", cookie: master.cookie, body: { storyPoints: 5 } });

    expect(four.status).toBe(400);
    expect(epic.status).toBe(409);
    expect(epic.body).toEqual({ refusal: "OnlyStoriesAndBugsHaveStoryPoints" });
  });
});

describe("ranking route", () => {
  it("lets the Product Owner rank the Backlog and shows the same order to a Team Member", async () => {
    const { owner, dev, projectId } = await givenBacklog();

    const ranked = await app.request("/api/work-items/NAK-4/rank", { method: "POST", cookie: owner.cookie, body: { afterKey: null } });
    const seen = await app.request(`/api/projects/${projectId}/backlog`, { cookie: dev.cookie });

    expect(ranked.status).toBe(200);
    expect(seen.body.items.map((item: { key: string }) => item.key)).toEqual(["NAK-4", "NAK-2", "NAK-3"]);
  });

  it("accepts a key typed in lower case, answers 403 to the Scrum Master, 404 to an unknown position, and 400 to a missing one", async () => {
    const { owner, master } = await givenBacklog();

    const lower = await app.request("/api/work-items/nak-2/rank", { method: "POST", cookie: owner.cookie, body: { afterKey: "nak-4" } });
    const refused = await app.request("/api/work-items/NAK-4/rank", { method: "POST", cookie: master.cookie, body: { afterKey: null } });
    const unknown = await app.request("/api/work-items/NAK-4/rank", { method: "POST", cookie: owner.cookie, body: { afterKey: "NAK-99" } });
    const invalid = await app.request("/api/work-items/NAK-4/rank", { method: "POST", cookie: owner.cookie, body: {} });

    expect(lower.status).toBe(200);
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotProductOwner" });
    expect(unknown.status).toBe(404);
    expect(invalid.status).toBe(400);
  });
});

describe("Backlog filter", () => {
  it("filters by type, Epic, and Ready from the query string", async () => {
    const { master, projectId } = await givenBacklog();
    await app.request("/api/work-items/NAK-2/story-points", { method: "POST", cookie: master.cookie, body: { storyPoints: 3 } });
    const keys = async (query: string) => {
      const response = await app.request(`/api/projects/${projectId}/backlog${query}`, { cookie: master.cookie });
      return response.body.items.map((item: { key: string }) => item.key);
    };

    expect(await keys("")).toEqual(["NAK-2", "NAK-3", "NAK-4"]);
    expect(await keys("?type=bug")).toEqual(["NAK-4"]);
    expect(await keys("?epic=NAK-1")).toEqual(["NAK-2"]);
    expect(await keys("?ready=true")).toEqual(["NAK-2"]);
    expect(await keys("?ready=false")).toEqual(["NAK-3", "NAK-4"]);
    expect(await keys("?type=story&ready=false")).toEqual(["NAK-3"]);
  });

  it("searches titles and keys from the query string, ignoring spaces around the text", async () => {
    const { dev, projectId } = await givenBacklog();
    const keys = async (query: string) => {
      const response = await app.request(`/api/projects/${projectId}/backlog${query}`, { cookie: dev.cookie });
      return response.body.items.map((item: { key: string }) => item.key);
    };

    expect(await keys("?search=%20SIGN%20IN%20")).toEqual(["NAK-4"]);
    expect(await keys("?search=nak-3")).toEqual(["NAK-3"]);
    expect(await keys("?search=&type=bug")).toEqual(["NAK-4"]);
  });

  it("answers 400 to a type or Ready value it does not know", async () => {
    const { owner, projectId } = await givenBacklog();

    const badType = await app.request(`/api/projects/${projectId}/backlog?type=epic`, { cookie: owner.cookie });
    const badReady = await app.request(`/api/projects/${projectId}/backlog?ready=maybe`, { cookie: owner.cookie });

    expect(badType.status).toBe(400);
    expect(badReady.status).toBe(400);
  });
});
