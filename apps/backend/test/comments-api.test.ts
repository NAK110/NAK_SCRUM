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

async function givenStory() {
  const adminCookie = await app.signInAs(firstAdminEmail, "Ada Admin");
  const owner = await givenSignedInPerson(adminCookie, "olga@nak.test", "Olga Owner");
  const master = await givenSignedInPerson(adminCookie, "sam@nak.test", "Sam Master");
  const dev = await givenSignedInPerson(adminCookie, "dev@nak.test", "Dev Member");
  const outsider = await givenSignedInPerson(adminCookie, "out@nak.test", "Out Sider");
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
  await app.request(`/api/projects/${created.body.id}/stories`, {
    method: "POST",
    cookie: owner.cookie,
    body: { title: "Reset my password", description: "", acceptanceCriteria: [] },
  });
  return { owner, master, dev, outsider };
}

describe("comment routes", () => {
  it("lets a member comment with a mention, shows it to the others, and lets only the author edit it", async () => {
    const { owner, dev } = await givenStory();

    const added = await app.request("/api/work-items/NAK-1/comments", {
      method: "POST",
      cookie: dev.cookie,
      body: { body: "@Olga Owner see this", mentionIds: [owner.id] },
    });
    const commentId = added.body.id as number;
    const shown = await app.request("/api/work-items/nak-1/comments", { cookie: owner.cookie });
    const edited = await app.request(`/api/comments/${commentId}/edit`, {
      method: "POST",
      cookie: dev.cookie,
      body: { body: "@Olga Owner see this now", mentionIds: [owner.id] },
    });
    const refused = await app.request(`/api/comments/${commentId}/edit`, {
      method: "POST",
      cookie: owner.cookie,
      body: { body: "Mine now", mentionIds: [] },
    });

    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({ body: "@Olga Owner see this", mentions: [{ id: owner.id }], canEdit: true });
    expect(shown.body).toMatchObject({
      canComment: true,
      comments: [{ id: commentId, author: { name: "Dev Member" }, canEdit: false }],
    });
    expect(edited.body).toMatchObject({ body: "@Olga Owner see this now" });
    expect(edited.body.editedAt).not.toBeNull();
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotCommentAuthor" });
  });

  it("answers 403 to an outsider, 404 to an unknown key, 409 to a bad mention, and 400 to a malformed body", async () => {
    const { outsider, dev } = await givenStory();
    const body = { body: "Hi", mentionIds: [] };

    const forbidden = await app.request("/api/work-items/NAK-1/comments", { method: "POST", cookie: outsider.cookie, body });
    const missing = await app.request("/api/work-items/NAK-9/comments", { cookie: dev.cookie });
    const badMention = await app.request("/api/work-items/NAK-1/comments", {
      method: "POST",
      cookie: dev.cookie,
      body: { body: "Hi", mentionIds: [outsider.id] },
    });
    const empty = await app.request("/api/work-items/NAK-1/comments", {
      method: "POST",
      cookie: dev.cookie,
      body: { body: "  ", mentionIds: [] },
    });
    const malformed = await app.request("/api/work-items/NAK-1/comments", {
      method: "POST",
      cookie: dev.cookie,
      body: { text: "Hi" },
    });

    expect(forbidden.status).toBe(403);
    expect(missing.status).toBe(404);
    expect(badMention.status).toBe(409);
    expect(badMention.body).toEqual({ refusal: "MentionNotProjectMember" });
    expect(empty.status).toBe(409);
    expect(empty.body).toEqual({ refusal: "InvalidComment" });
    expect(malformed.status).toBe(400);
  });
});
