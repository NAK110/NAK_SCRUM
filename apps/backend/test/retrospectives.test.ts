import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenActiveSprint, givenPlannedSprint, givenProject, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function closeSprint(people: People, sprintId: number, closedAt: Date) {
  const shown = await rules.listSprints(people.master, people.project.id);
  const sprint = shown.ok ? shown.value.sprints.find((each) => each.id === sprintId) : undefined;
  const destinations = (sprint?.items ?? []).map((item) => ({ key: item.key, sprintId: null }));
  const closed = await rules.closeSprint(people.master, sprintId, destinations, closedAt);
  if (!closed.ok) throw new Error(`could not close the Sprint: ${closed.refusal}`);
}

async function givenClosedSprint(people: People, name: string, closedAt = clock.now()) {
  const sprint = await givenActiveSprint(people, { name });
  await closeSprint(people, sprint.id, closedAt);
  return sprint;
}

const entry = { heading: "went_well", text: "Short reviews" } as const;

describe("adding to a Retrospective", () => {
  it("lets any member add an entry under each heading of the active Sprint, shown with its author", async () => {
    const people = await givenProject();
    const sprint = await givenActiveSprint(people);

    await rules.addRetrospectiveEntry(people.owner, sprint.id, { heading: "went_well", text: "Short reviews" }, clock.now());
    await rules.addRetrospectiveEntry(people.master, sprint.id, { heading: "didnt_go_well", text: "Late start" }, clock.now());
    await rules.addRetrospectiveEntry(people.dev, sprint.id, { heading: "actions", text: "Plan on Monday" }, clock.now());
    const shown = await rules.showRetrospective(people.tester, people.project.id);

    expect(shown.ok && shown.value).toMatchObject({
      canAdd: true,
      sprint: { id: sprint.id, name: "Sprint 1", state: "active" },
      entries: [
        { heading: "went_well", text: "Short reviews", author: { name: "Olga Owner" }, editedAt: null, canChange: false },
        { heading: "didnt_go_well", text: "Late start", author: { name: "Sam Master" }, canChange: false },
        { heading: "actions", text: "Plan on Monday", author: { name: "Dev Member" }, canChange: false },
      ],
    });
  });
});

describe("choosing the Sprint", () => {
  it("opens the active Sprint, and lists the closed ones to pick from, the last closed first", async () => {
    const people = await givenProject();
    const first = await givenClosedSprint(people, "Sprint 1", new Date("2026-03-03T01:00:00.000Z"));
    const second = await givenClosedSprint(people, "Sprint 2", new Date("2026-03-04T01:00:00.000Z"));
    const third = await givenActiveSprint(people, { name: "Sprint 3" });
    await givenPlannedSprint(people, { name: "Sprint 4" });

    const shown = await rules.showRetrospective(people.dev, people.project.id);

    expect(shown.ok && shown.value.sprint).toMatchObject({ id: third.id, state: "active" });
    expect(shown.ok && shown.value.sprints.map((sprint) => sprint.id)).toEqual([third.id, second.id, first.id]);
  });

  it("opens the last closed Sprint when none is active", async () => {
    const people = await givenProject();
    const later = await givenClosedSprint(people, "Closed later", new Date("2026-03-09T01:00:00.000Z"));
    await givenClosedSprint(people, "Closed earlier", new Date("2026-03-05T01:00:00.000Z"));

    const shown = await rules.showRetrospective(people.dev, people.project.id);

    expect(shown.ok && shown.value.sprint).toMatchObject({ id: later.id, state: "closed" });
  });

  it("keeps each Sprint's entries apart, and takes entries after the Sprint closes", async () => {
    const people = await givenProject();
    const first = await givenClosedSprint(people, "Sprint 1");
    const second = await givenActiveSprint(people, { name: "Sprint 2" });
    await rules.addRetrospectiveEntry(people.dev, second.id, { heading: "actions", text: "Now" }, clock.now());

    const added = await rules.addRetrospectiveEntry(people.dev, first.id, entry, clock.now());
    const shown = await rules.showRetrospective(people.dev, people.project.id, first.id);

    expect(added.ok).toBe(true);
    expect(shown.ok && shown.value).toMatchObject({ sprint: { id: first.id }, canAdd: true });
    expect(shown.ok && shown.value.entries.map((each) => each.text)).toEqual(["Short reviews"]);
  });

  it("is empty while the Project has no active or closed Sprint", async () => {
    const people = await givenProject();
    await givenPlannedSprint(people);

    const shown = await rules.showRetrospective(people.dev, people.project.id);

    expect(shown).toEqual({ ok: true, value: { sprints: [], sprint: null, canAdd: false, entries: [] } });
  });

  it("refuses a planned Sprint, another Project's Sprint, and a Sprint that does not exist", async () => {
    const people = await givenProject();
    const planned = await givenPlannedSprint(people);
    const other = await rules.createProject(people.admin, { name: "Other", key: "OTH", productOwnerId: people.owner.id, scrumMasterId: people.master.id });
    if (!other.ok) throw new Error(`could not create the Project: ${other.refusal}`);

    expect(await rules.addRetrospectiveEntry(people.dev, planned.id, entry, clock.now())).toEqual({ ok: false, refusal: "SprintNotStarted" });
    expect(await rules.showRetrospective(people.dev, people.project.id, planned.id)).toEqual({ ok: false, refusal: "SprintNotStarted" });
    expect(await rules.showRetrospective(people.owner, other.value.id, planned.id)).toEqual({ ok: false, refusal: "NotFound" });
    expect(await rules.addRetrospectiveEntry(people.dev, 9999, entry, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
    expect(await rules.showRetrospective(people.dev, 9999)).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("who can read and write a Retrospective", () => {
  it("lets an Administrator who is not a member read but not add, and refuses other people outside the Project", async () => {
    const people = await givenProject();
    const sprint = await givenActiveSprint(people);
    await rules.addRetrospectiveEntry(people.dev, sprint.id, entry, clock.now());

    const asAdmin = await rules.showRetrospective(people.admin, people.project.id);

    expect(asAdmin.ok && asAdmin.value).toMatchObject({ canAdd: false, entries: [{ text: "Short reviews", canChange: false }] });
    expect(await rules.addRetrospectiveEntry(people.admin, sprint.id, entry, clock.now())).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.showRetrospective(people.outsider, people.project.id)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.addRetrospectiveEntry(people.outsider, sprint.id, entry, clock.now())).toEqual({ ok: false, refusal: "NotProjectMember" });
  });
});

describe("the text of an entry", () => {
  it("refuses empty text and text longer than a comment may be", async () => {
    const people = await givenProject();
    const sprint = await givenActiveSprint(people);
    const add = (text: string) => rules.addRetrospectiveEntry(people.dev, sprint.id, { heading: "actions", text }, clock.now());

    expect(await add("   ")).toEqual({ ok: false, refusal: "InvalidRetrospectiveEntry" });
    expect(await add("a".repeat(5001))).toEqual({ ok: false, refusal: "InvalidRetrospectiveEntry" });
    expect((await add("a".repeat(5000))).ok).toBe(true);
  });
});

async function givenEntry(people: People, sprintId: number) {
  const added = await rules.addRetrospectiveEntry(people.dev, sprintId, entry, clock.now());
  if (!added.ok) throw new Error(`could not add the entry: ${added.refusal}`);
  return added.value;
}

async function entriesSeenBy(people: People, person: { id: number }) {
  const shown = await rules.showRetrospective(person, people.project.id);
  return shown.ok ? shown.value.entries : [];
}

describe("changing an entry", () => {
  it("lets the author edit it, in an active Sprint and in a closed one", async () => {
    const people = await givenProject();
    const sprint = await givenActiveSprint(people);
    const added = await givenEntry(people, sprint.id);
    const later = new Date("2026-03-03T04:00:00.000Z");

    const edited = await rules.editRetrospectiveEntry(people.dev, added.id, { text: "  Shorter reviews " }, later);
    await closeSprint(people, sprint.id, later);
    const again = await rules.editRetrospectiveEntry(people.dev, added.id, { text: "Much shorter reviews" }, later);

    expect(edited.ok && edited.value).toMatchObject({ text: "Shorter reviews", heading: "went_well", editedAt: later.toISOString() });
    expect(again.ok).toBe(true);
    expect(await entriesSeenBy(people, people.dev)).toMatchObject([{ text: "Much shorter reviews", canChange: true }]);
  });

  it("lets the author delete it", async () => {
    const people = await givenProject();
    const sprint = await givenActiveSprint(people);
    const added = await givenEntry(people, sprint.id);

    const deleted = await rules.deleteRetrospectiveEntry(people.dev, added.id);

    expect(deleted.ok).toBe(true);
    expect(await entriesSeenBy(people, people.dev)).toEqual([]);
  });

  it("refuses everyone but the author, even the Scrum Master and an Administrator", async () => {
    const people = await givenProject();
    const sprint = await givenActiveSprint(people);
    const added = await givenEntry(people, sprint.id);
    const refused = { ok: false, refusal: "NotEntryAuthor" };

    for (const person of [people.owner, people.master, people.tester, people.admin, people.outsider]) {
      expect(await rules.editRetrospectiveEntry(person, added.id, { text: "Not yours" }, clock.now())).toEqual(refused);
      expect(await rules.deleteRetrospectiveEntry(person, added.id)).toEqual(refused);
    }

    expect(await entriesSeenBy(people, people.dev)).toMatchObject([{ text: "Short reviews", editedAt: null }]);
  });

  it("refuses an author who is no longer in the Project", async () => {
    const people = await givenProject();
    const sprint = await givenActiveSprint(people);
    const added = await givenEntry(people, sprint.id);
    await closeSprint(people, sprint.id, clock.now());
    await rules.removeTeamMember(people.master, people.project.id, people.dev.id, clock.now());
    const refused = { ok: false, refusal: "NotProjectMember" };

    expect(await rules.editRetrospectiveEntry(people.dev, added.id, { text: "After" }, clock.now())).toEqual(refused);
    expect(await rules.deleteRetrospectiveEntry(people.dev, added.id)).toEqual(refused);
  });

  it("offers no change to an author who left the Project and can still read it as an Administrator", async () => {
    const people = await givenProject();
    const sprint = await givenActiveSprint(people);
    await rules.addTeamMember(people.master, people.project.id, people.admin.id);
    await rules.addRetrospectiveEntry(people.admin, sprint.id, entry, clock.now());
    await rules.removeTeamMember(people.master, people.project.id, people.admin.id, clock.now());

    expect(await entriesSeenBy(people, people.admin)).toMatchObject([{ text: "Short reviews", canChange: false }]);
  });

  it("refuses an empty or too long text, and an entry that does not exist", async () => {
    const people = await givenProject();
    const sprint = await givenActiveSprint(people);
    const added = await givenEntry(people, sprint.id);
    const refused = { ok: false, refusal: "InvalidRetrospectiveEntry" };

    expect(await rules.editRetrospectiveEntry(people.dev, added.id, { text: " " }, clock.now())).toEqual(refused);
    expect(await rules.editRetrospectiveEntry(people.dev, added.id, { text: "a".repeat(5001) }, clock.now())).toEqual(refused);
    expect(await rules.editRetrospectiveEntry(people.dev, 9999, { text: "Hi" }, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
    expect(await rules.deleteRetrospectiveEntry(people.dev, 9999)).toEqual({ ok: false, refusal: "NotFound" });
  });
});
