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

const post = (cookie: string, path: string, body: unknown = {}) => app.request(path, { method: "POST", cookie, body });

async function givenSignedInPerson(adminCookie: string, email: string, name: string) {
  const invited = await post(adminCookie, "/api/people/invitations", { email });
  const cookie = await app.signInAs(email, name);
  return { id: invited.body.id as number, cookie };
}

async function givenActiveSprint() {
  const adminCookie = await app.signInAs(firstAdminEmail, "Ada Admin");
  const owner = await givenSignedInPerson(adminCookie, "olga@nak.test", "Olga Owner");
  const master = await givenSignedInPerson(adminCookie, "sam@nak.test", "Sam Master");
  const dev = await givenSignedInPerson(adminCookie, "dev@nak.test", "Dev Member");
  const outsider = await givenSignedInPerson(adminCookie, "out@nak.test", "Out Sider");
  const project = await post(adminCookie, "/api/projects", { name: "Nak", key: "NAK", productOwnerId: owner.id, scrumMasterId: master.id });
  const projectId = project.body.id as number;
  await post(master.cookie, `/api/projects/${projectId}/members`, { personId: dev.id });
  await post(owner.cookie, `/api/projects/${projectId}/stories`, { title: "Reset my password", description: "d", acceptanceCriteria: ["A link arrives"] });
  await post(master.cookie, "/api/work-items/NAK-1/story-points", { storyPoints: 3 });
  const sprint = await post(master.cookie, `/api/projects/${projectId}/sprints`, { name: "Sprint 1", goal: "Recover accounts", startDate: "2026-03-02" });
  const sprintId = sprint.body.id as number;
  await post(master.cookie, `/api/sprints/${sprintId}/items`, { key: "NAK-1" });
  await post(master.cookie, "/api/work-items/NAK-1/assignee", { assigneeId: dev.id });
  await post(master.cookie, "/api/work-items/NAK-1/timeline", { startDate: "2026-03-02", dueDate: "2026-03-06" });
  await post(master.cookie, `/api/sprints/${sprintId}/start`);
  return { adminCookie, owner, dev, outsider, projectId, sprintId };
}

describe("retrospective routes", () => {
  it("lets a member add, edit, and delete an entry that the others can read", async () => {
    const { owner, dev, projectId, sprintId } = await givenActiveSprint();

    const added = await post(dev.cookie, `/api/sprints/${sprintId}/retrospective`, { heading: "actions", text: "Plan on Monday" });
    const entryId = added.body.id as number;
    const edited = await post(dev.cookie, `/api/retrospective-entries/${entryId}/edit`, { text: "Plan on Friday" });
    const shown = await app.request(`/api/projects/${projectId}/retrospective?sprintId=${sprintId}`, { cookie: owner.cookie });
    const notAuthor = await post(owner.cookie, `/api/retrospective-entries/${entryId}/delete`);
    const deleted = await post(dev.cookie, `/api/retrospective-entries/${entryId}/delete`);
    const after = await app.request(`/api/projects/${projectId}/retrospective`, { cookie: owner.cookie });

    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({ heading: "actions", author: { name: "Dev Member" }, canChange: true });
    expect(edited.status).toBe(200);
    expect(shown.body).toMatchObject({
      sprint: { id: sprintId, state: "active" },
      canAdd: true,
      entries: [{ id: entryId, text: "Plan on Friday", canChange: false }],
    });
    expect(notAuthor.status).toBe(403);
    expect(notAuthor.body).toEqual({ refusal: "NotEntryAuthor" });
    expect(deleted.status).toBe(200);
    expect(after.body.entries).toEqual([]);
  });

  it("answers 403 to an outsider and an Administrator who adds, 404 to an unknown id, 409 to empty text, and 400 to a malformed request", async () => {
    const { adminCookie, dev, outsider, projectId, sprintId } = await givenActiveSprint();
    const addPath = `/api/sprints/${sprintId}/retrospective`;
    const body = { heading: "went_well", text: "Hi" };

    const outsiderRead = await app.request(`/api/projects/${projectId}/retrospective`, { cookie: outsider.cookie });
    const adminAdd = await post(adminCookie, addPath, body);
    const missingSprint = await post(dev.cookie, "/api/sprints/999/retrospective", body);
    const missingEntry = await post(dev.cookie, "/api/retrospective-entries/abc/delete");
    const empty = await post(dev.cookie, addPath, { heading: "went_well", text: "  " });
    const badHeading = await post(dev.cookie, addPath, { heading: "praise", text: "Hi" });
    const tooLong = await post(dev.cookie, addPath, { heading: "went_well", text: "a".repeat(5001) });
    const badQuery = await app.request(`/api/projects/${projectId}/retrospective?sprintId=abc`, { cookie: dev.cookie });

    expect(outsiderRead.status).toBe(403);
    expect(adminAdd.status).toBe(403);
    expect(missingSprint.status).toBe(404);
    expect(missingEntry.status).toBe(404);
    expect(empty.status).toBe(409);
    expect(empty.body).toEqual({ refusal: "InvalidRetrospectiveEntry" });
    expect(badHeading.status).toBe(400);
    expect(tooLong.status).toBe(400);
    expect(badQuery.status).toBe(400);
  });
});
