import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClock, db, givenAdministrator, givenMember, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function givenPeople() {
  const admin = await givenAdministrator();
  const owner = await givenMember(admin, "olga@nak.test", "Olga Owner");
  const master = await givenMember(admin, "sam@nak.test", "Sam Master");
  const dev = await givenMember(admin, "dev@nak.test", "Dev Member");
  const other = await givenMember(admin, "other@nak.test", "Other Person");
  return { admin, owner, master, dev, other };
}

async function givenProject(people: Awaited<ReturnType<typeof givenPeople>>, key = "NAK") {
  const created = await rules.createProject(people.admin, {
    name: "Nak",
    key,
    productOwnerId: people.owner.id,
    scrumMasterId: people.master.id,
  });
  if (!created.ok) throw new Error(`could not create the Project: ${created.refusal}`);
  return created.value;
}

const roles = (project: { members: { personId: number; role: string }[] }) =>
  Object.fromEntries(project.members.map((member) => [member.personId, member.role]));

describe("creating a Project", () => {
  it("gives a Sprint length of 2 weeks by default and exactly one Product Owner and one Scrum Master", async () => {
    const people = await givenPeople();

    const project = await givenProject(people);

    expect(project).toMatchObject({ name: "Nak", key: "NAK", sprintLengthDays: 14 });
    expect(roles(project)).toEqual({ [people.owner.id]: "product_owner", [people.master.id]: "scrum_master" });
  });

  it("keeps a Sprint length that the Administrator chose", async () => {
    const { admin, owner, master } = await givenPeople();

    const created = await rules.createProject(admin, {
      name: "Nak",
      key: "NAK",
      sprintLengthDays: 7,
      productOwnerId: owner.id,
      scrumMasterId: master.id,
    });

    expect(created).toEqual({ ok: true, value: expect.objectContaining({ sprintLengthDays: 7 }) });
  });

  it("refuses a key that another Project already has", async () => {
    const people = await givenPeople();
    await givenProject(people);

    const again = await rules.createProject(people.admin, {
      name: "Another",
      key: "NAK",
      productOwnerId: people.owner.id,
      scrumMasterId: people.master.id,
    });

    expect(again).toEqual({ ok: false, refusal: "ProjectKeyTaken" });
  });

  it("refuses someone who is not an Administrator", async () => {
    const { owner, master } = await givenPeople();

    const created = await rules.createProject(owner, {
      name: "Nak",
      key: "NAK",
      productOwnerId: owner.id,
      scrumMasterId: master.id,
    });

    expect(created).toEqual({ ok: false, refusal: "NotAdministrator" });
  });

  it("refuses one person as both Product Owner and Scrum Master", async () => {
    const { admin, owner } = await givenPeople();

    const created = await rules.createProject(admin, {
      name: "Nak",
      key: "NAK",
      productOwnerId: owner.id,
      scrumMasterId: owner.id,
    });

    expect(created).toEqual({ ok: false, refusal: "PersonHoldsAnotherRole" });
  });

  it("accepts an invited person but refuses a deactivated one and an unknown one", async () => {
    const { admin, owner, master } = await givenPeople();
    const invited = await rules.invitePerson(admin, { email: "invited@nak.test" }, clock.now());
    if (!invited.ok) throw new Error("setup failed");
    await rules.deactivatePerson(admin, master.id, clock.now());

    const withInvited = await rules.createProject(admin, {
      name: "A",
      key: "AA",
      productOwnerId: invited.value.id,
      scrumMasterId: owner.id,
    });
    const withDeactivated = await rules.createProject(admin, {
      name: "B",
      key: "BB",
      productOwnerId: owner.id,
      scrumMasterId: master.id,
    });
    const withUnknown = await rules.createProject(admin, {
      name: "C",
      key: "CC",
      productOwnerId: owner.id,
      scrumMasterId: 9999,
    });

    expect(withInvited.ok).toBe(true);
    expect(withDeactivated).toEqual({ ok: false, refusal: "PersonDeactivated" });
    expect(withUnknown).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("replacing the Product Owner or the Scrum Master", () => {
  it("makes the replaced Product Owner a Team Member", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);

    const replaced = await rules.replaceProductOwner(people.admin, project.id, people.other.id);

    expect(replaced.ok && roles(replaced.value)).toEqual({
      [people.other.id]: "product_owner",
      [people.owner.id]: "team_member",
      [people.master.id]: "scrum_master",
    });
  });

  it("makes the replaced Scrum Master a Team Member, and promotes a current Team Member", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);
    await rules.addTeamMember(people.master, project.id, people.dev.id);

    const replaced = await rules.replaceScrumMaster(people.admin, project.id, people.dev.id);

    expect(replaced.ok && roles(replaced.value)).toEqual({
      [people.owner.id]: "product_owner",
      [people.master.id]: "team_member",
      [people.dev.id]: "scrum_master",
    });
  });

  it("refuses a person who already holds the other leading role", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);

    const replaced = await rules.replaceProductOwner(people.admin, project.id, people.master.id);

    expect(replaced).toEqual({ ok: false, refusal: "PersonHoldsAnotherRole" });
  });

  it("refuses someone who is not an Administrator, even the Scrum Master", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);

    const replaced = await rules.replaceProductOwner(people.master, project.id, people.other.id);

    expect(replaced).toEqual({ ok: false, refusal: "NotAdministrator" });
  });

  it("brings back a removed Team Member as the new Product Owner", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);
    await rules.addTeamMember(people.master, project.id, people.dev.id);
    await rules.removeTeamMember(people.master, project.id, people.dev.id, clock.now());

    const replaced = await rules.replaceProductOwner(people.admin, project.id, people.dev.id);

    expect(replaced.ok && roles(replaced.value)[people.dev.id]).toBe("product_owner");
  });
});

describe("managing Team Members", () => {
  it("lets the Scrum Master add an active person and an invited person", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);
    const invited = await rules.invitePerson(people.admin, { email: "invited@nak.test" }, clock.now());
    if (!invited.ok) throw new Error("setup failed");

    const first = await rules.addTeamMember(people.master, project.id, people.dev.id);
    const second = await rules.addTeamMember(people.master, project.id, invited.value.id);

    expect(first.ok).toBe(true);
    expect(second.ok && roles(second.value)).toMatchObject({
      [people.dev.id]: "team_member",
      [invited.value.id]: "team_member",
    });
  });

  it("refuses a person who is already in the Project", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);
    await rules.addTeamMember(people.master, project.id, people.dev.id);

    const again = await rules.addTeamMember(people.master, project.id, people.dev.id);
    const leader = await rules.addTeamMember(people.master, project.id, people.owner.id);

    expect(again).toEqual({ ok: false, refusal: "PersonAlreadyMember" });
    expect(leader).toEqual({ ok: false, refusal: "PersonAlreadyMember" });
  });

  it("refuses a deactivated person and an unknown person", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);
    await rules.deactivatePerson(people.admin, people.dev.id, clock.now());

    const deactivated = await rules.addTeamMember(people.master, project.id, people.dev.id);
    const unknown = await rules.addTeamMember(people.master, project.id, 9999);

    expect(deactivated).toEqual({ ok: false, refusal: "PersonDeactivated" });
    expect(unknown).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("lets the Scrum Master remove a Team Member and add them again", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);
    await rules.addTeamMember(people.master, project.id, people.dev.id);

    const removed = await rules.removeTeamMember(people.master, project.id, people.dev.id, clock.now());
    const again = await rules.addTeamMember(people.master, project.id, people.dev.id);

    expect(removed.ok && roles(removed.value)).not.toHaveProperty(String(people.dev.id));
    expect(again.ok && roles(again.value)[people.dev.id]).toBe("team_member");
  });

  it("refuses to remove the Product Owner, the Scrum Master, or someone who is not a member", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);

    const owner = await rules.removeTeamMember(people.master, project.id, people.owner.id, clock.now());
    const master = await rules.removeTeamMember(people.master, project.id, people.master.id, clock.now());
    const stranger = await rules.removeTeamMember(people.master, project.id, people.other.id, clock.now());

    expect(owner).toEqual({ ok: false, refusal: "NotTeamMember" });
    expect(master).toEqual({ ok: false, refusal: "NotTeamMember" });
    expect(stranger).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("refuses everyone but the Scrum Master of that Project", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);
    const otherProject = await givenProject({ ...people, owner: people.dev, master: people.other }, "OTH");

    const byOwner = await rules.addTeamMember(people.owner, project.id, people.dev.id);
    const byAdmin = await rules.addTeamMember(people.admin, project.id, people.dev.id);
    const byOtherProjectsMaster = await rules.addTeamMember(people.other, project.id, people.dev.id);
    const removeByOtherProjectsMaster = await rules.removeTeamMember(people.other, project.id, people.dev.id, clock.now());

    expect(otherProject.id).not.toBe(project.id);
    expect(byOwner).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(byAdmin).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(byOtherProjectsMaster).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(removeByOtherProjectsMaster).toEqual({ ok: false, refusal: "NotScrumMaster" });
  });
});

describe("roles across Projects", () => {
  it("lets a person hold a different role in each Project", async () => {
    const people = await givenPeople();
    const first = await givenProject(people);

    const second = await givenProject({ ...people, owner: people.master, master: people.owner }, "OTH");

    expect(roles(first)[people.owner.id]).toBe("product_owner");
    expect(roles(second)[people.owner.id]).toBe("scrum_master");
  });
});

describe("seeing Projects", () => {
  it("lists only the Projects a person belongs to, with their role", async () => {
    const people = await givenPeople();
    const mine = await givenProject(people);
    await givenProject({ ...people, owner: people.dev, master: people.other }, "OTH");

    const list = await rules.listProjects(people.owner);

    expect(list).toEqual({ ok: true, value: [expect.objectContaining({ id: mine.id, myRole: "product_owner" })] });
  });

  it("stops listing a Project once the person is removed from it", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);
    await rules.addTeamMember(people.master, project.id, people.dev.id);
    await rules.removeTeamMember(people.master, project.id, people.dev.id, clock.now());

    const list = await rules.listProjects(people.dev);
    const shown = await rules.showProject(people.dev, project.id);

    expect(list).toEqual({ ok: true, value: [] });
    expect(shown).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("refuses to show a Project to someone outside it", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);

    const shown = await rules.showProject(people.other, project.id);

    expect(shown).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("lets an Administrator who is not a member read every Project, with no role", async () => {
    const people = await givenPeople();
    const project = await givenProject(people);

    const shown = await rules.showProject(people.admin, project.id);
    const list = await rules.listProjects(people.admin);

    expect(shown).toEqual({ ok: true, value: expect.objectContaining({ id: project.id, myRole: null }) });
    expect(list).toEqual({ ok: true, value: [expect.objectContaining({ id: project.id, myRole: null })] });
  });

  it("answers NotFound for a Project that does not exist", async () => {
    const { admin } = await givenPeople();

    expect(await rules.showProject(admin, 9999)).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("the directory", () => {
  it("lists invited and active people for anyone, without deactivated people or cancelled invitations", async () => {
    const people = await givenPeople();
    const invited = await rules.invitePerson(people.admin, { email: "invited@nak.test" }, clock.now());
    const cancelled = await rules.invitePerson(people.admin, { email: "cancelled@nak.test" }, clock.now());
    if (!invited.ok || !cancelled.ok) throw new Error("setup failed");
    await rules.cancelInvitation(people.admin, cancelled.value.invitationId!, clock.now());
    await rules.deactivatePerson(people.admin, people.other.id, clock.now());

    const directory = await rules.listDirectory(people.dev);

    expect(directory.ok && directory.value.map((person) => person.email)).toEqual([
      "first.admin@nak.test",
      "olga@nak.test",
      "sam@nak.test",
      "dev@nak.test",
      "invited@nak.test",
    ]);
  });
});
