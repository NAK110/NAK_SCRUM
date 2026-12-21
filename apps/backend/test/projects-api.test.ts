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

async function givenProjectWithPeople() {
  const adminCookie = await app.signInAs(firstAdminEmail, "Ada Admin");
  const owner = await givenSignedInPerson(adminCookie, "olga@nak.test", "Olga Owner");
  const master = await givenSignedInPerson(adminCookie, "sam@nak.test", "Sam Master");
  const outsider = await givenSignedInPerson(adminCookie, "out@nak.test", "Out Sider");
  const created = await app.request("/api/projects", {
    method: "POST",
    cookie: adminCookie,
    body: { name: "Nak", key: "NAK", productOwnerId: owner.id, scrumMasterId: master.id },
  });
  return { adminCookie, owner, master, outsider, project: created.body };
}

describe("project routes", () => {
  it("lets an Administrator create a Project with a default Sprint length", async () => {
    const { project } = await givenProjectWithPeople();

    expect(project).toMatchObject({ name: "Nak", key: "NAK", sprintLengthDays: 14, myRole: null });
    expect(project.members.map((member: { role: string }) => member.role)).toEqual(["product_owner", "scrum_master"]);
  });

  it("answers 400 for a malformed key and 409 for a key that is taken", async () => {
    const { adminCookie, owner, master } = await givenProjectWithPeople();
    const body = { name: "Nak", productOwnerId: owner.id, scrumMasterId: master.id };

    const malformed = await app.request("/api/projects", { method: "POST", cookie: adminCookie, body: { ...body, key: "n" } });
    const taken = await app.request("/api/projects", { method: "POST", cookie: adminCookie, body: { ...body, key: "NAK" } });

    expect(malformed.status).toBe(400);
    expect(taken.status).toBe(409);
    expect(taken.body).toEqual({ refusal: "ProjectKeyTaken" });
  });

  it("refuses a person who is not an Administrator from creating a Project", async () => {
    const { owner, master } = await givenProjectWithPeople();

    const response = await app.request("/api/projects", {
      method: "POST",
      cookie: owner.cookie,
      body: { name: "Mine", key: "MINE", productOwnerId: owner.id, scrumMasterId: master.id },
    });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ refusal: "NotAdministrator" });
  });

  it("lists a member's own Projects and refuses an outsider who opens a Project by its link", async () => {
    const { owner, outsider, project } = await givenProjectWithPeople();

    const mine = await app.request("/api/projects", { cookie: owner.cookie });
    const theirs = await app.request("/api/projects", { cookie: outsider.cookie });
    const opened = await app.request(`/api/projects/${project.id}`, { cookie: outsider.cookie });

    expect(mine.body.projects).toEqual([expect.objectContaining({ key: "NAK", myRole: "product_owner" })]);
    expect(theirs.body.projects).toEqual([]);
    expect(opened.status).toBe(403);
    expect(opened.body).toEqual({ refusal: "NotProjectMember" });
  });

  it("lets an Administrator who is not a member read a Project", async () => {
    const { adminCookie, project } = await givenProjectWithPeople();

    const opened = await app.request(`/api/projects/${project.id}`, { cookie: adminCookie });

    expect(opened.status).toBe(200);
    expect(opened.body.myRole).toBeNull();
  });

  it("lets the Scrum Master add and remove a Team Member, and refuses the Administrator", async () => {
    const { adminCookie, master, outsider, project } = await givenProjectWithPeople();

    const refused = await app.request(`/api/projects/${project.id}/members`, {
      method: "POST",
      cookie: adminCookie,
      body: { personId: outsider.id },
    });
    const added = await app.request(`/api/projects/${project.id}/members`, {
      method: "POST",
      cookie: master.cookie,
      body: { personId: outsider.id },
    });
    const removed = await app.request(`/api/projects/${project.id}/members/remove`, {
      method: "POST",
      cookie: master.cookie,
      body: { personId: outsider.id },
    });

    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ refusal: "NotScrumMaster" });
    expect(added.body.members).toHaveLength(3);
    expect(removed.body.members).toHaveLength(2);
  });

  it("lets an Administrator replace the Product Owner and the Scrum Master", async () => {
    const { adminCookie, owner, master, outsider, project } = await givenProjectWithPeople();

    const productOwner = await app.request(`/api/projects/${project.id}/product-owner`, {
      method: "POST",
      cookie: adminCookie,
      body: { personId: outsider.id },
    });
    const scrumMaster = await app.request(`/api/projects/${project.id}/scrum-master`, {
      method: "POST",
      cookie: adminCookie,
      body: { personId: owner.id },
    });

    expect(productOwner.status).toBe(200);
    expect(scrumMaster.status).toBe(200);
    const roleOf = (id: number) => scrumMaster.body.members.find((m: { personId: number }) => m.personId === id).role;
    expect(roleOf(owner.id)).toBe("scrum_master");
    expect(roleOf(master.id)).toBe("team_member");
    expect(roleOf(outsider.id)).toBe("product_owner");
  });

  it("answers 404 for a Project id that is not a number", async () => {
    const { adminCookie } = await givenProjectWithPeople();

    const response = await app.request("/api/projects/abc", { cookie: adminCookie });

    expect(response.status).toBe(404);
  });
});
