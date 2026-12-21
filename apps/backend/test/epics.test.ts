import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClock, db, resetDatabase, rules } from "./helpers";
import { givenProject, type People } from "./fixtures";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const epicContent = { title: "Account recovery", description: "Everything about getting back into an account." };
const storyContent = { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] };

async function givenEpic(people: People, overrides: Partial<typeof epicContent> = {}) {
  const created = await rules.createEpic(people.owner, people.project.id, { ...epicContent, ...overrides }, clock.now());
  if (!created.ok) throw new Error(`could not create the Epic: ${created.refusal}`);
  return created.value;
}

async function givenStory(people: People, overrides: Partial<typeof storyContent & { epicKey: string | null }> = {}) {
  const created = await rules.createStory(people.owner, people.project.id, { ...storyContent, ...overrides }, clock.now());
  if (!created.ok) throw new Error(`could not create the Story: ${created.refusal}`);
  return created.value;
}

describe("creating an Epic", () => {
  it("lets the Product Owner and the Scrum Master create an Epic that takes the next key", async () => {
    const people = await givenProject();

    const byOwner = await rules.createEpic(people.owner, people.project.id, epicContent, clock.now());
    const byMaster = await rules.createEpic(people.master, people.project.id, epicContent, clock.now());

    expect(byOwner).toEqual({
      ok: true,
      value: expect.objectContaining({ type: "epic", key: "NAK-1", version: 1, canEdit: true, stories: [], ...epicContent }),
    });
    expect(byMaster).toMatchObject({ ok: true, value: { key: "NAK-2" } });
  });

  it("refuses a Team Member, an outsider, an Administrator outside the Project, and an unknown Project", async () => {
    const people = await givenProject();
    const create = (actor: People["dev"], projectId = people.project.id) =>
      rules.createEpic(actor, projectId, epicContent, clock.now());

    expect(await create(people.dev)).toEqual({ ok: false, refusal: "NotProductOwnerOrScrumMaster" });
    expect(await create(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await create(people.admin)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await create(people.owner, 9999)).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("keeps Epics out of the Backlog's ranked list and lists them beside it", async () => {
    const people = await givenProject();
    await givenEpic(people);
    await givenStory(people);

    const backlog = await rules.showBacklog(people.dev, people.project.id);

    expect(backlog).toMatchObject({
      ok: true,
      value: { items: [{ key: "NAK-2", title: "Reset my password", type: "story" }], epics: [{ key: "NAK-1", title: "Account recovery" }] },
    });
  });
});

describe("an Epic's page", () => {
  it("shows the Epic with its history to a Project member and lets only the Product Owner and Scrum Master edit it", async () => {
    const people = await givenProject();
    await givenEpic(people);

    const asDev = await rules.showWorkItem(people.dev, "NAK-1");
    const asMaster = await rules.showWorkItem(people.master, "NAK-1");
    const asOutsider = await rules.showWorkItem(people.outsider, "NAK-1");

    expect(asDev).toEqual({
      ok: true,
      value: expect.objectContaining({ type: "epic", canEdit: false, ...epicContent }),
    });
    expect(asMaster).toMatchObject({ ok: true, value: { canEdit: true } });
    expect(asOutsider).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("lists the Stories in the Epic and nothing else", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    await givenStory(people, { title: "In the Epic", epicKey: epic.key });
    await givenStory(people, { title: "Also in the Epic", epicKey: epic.key });
    await givenStory(people, { title: "In no Epic" });

    const shown = await rules.showWorkItem(people.dev, epic.key);

    expect(shown).toMatchObject({
      ok: true,
      value: { stories: [{ key: "NAK-2", title: "In the Epic" }, { key: "NAK-3", title: "Also in the Epic" }] },
    });
  });

  it("starts its history with the creation, and records each edit", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    clock.advanceDays(1);

    const edited = await rules.editEpic(
      people.master,
      epic.key,
      { title: "Getting back in", description: epicContent.description, version: epic.version },
      clock.now(),
    );

    expect(edited).toMatchObject({ ok: true, value: { title: "Getting back in", version: 2 } });
    expect(edited.ok && edited.value.history).toEqual([
      expect.objectContaining({ kind: "created", actor: { id: people.owner.id, name: "Olga Owner" }, newValue: epicContent }),
      {
        id: expect.any(Number),
        kind: "title_changed",
        actor: { id: people.master.id, name: "Sam Master" },
        occurredAt: clock.now().toISOString(),
        oldValue: "Account recovery",
        newValue: "Getting back in",
      },
    ]);
  });

  it("refuses an edit by a Team Member, of an outdated version, or of a key that is not an Epic", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    const story = await givenStory(people);
    const edit = { ...epicContent, title: "Changed", version: 1 };

    expect(await rules.editEpic(people.dev, epic.key, edit, clock.now())).toEqual({
      ok: false,
      refusal: "NotProductOwnerOrScrumMaster",
    });
    expect(await rules.editEpic(people.owner, epic.key, { ...edit, version: 7 }, clock.now())).toEqual({
      ok: false,
      refusal: "OutdatedVersion",
    });
    expect(await rules.editEpic(people.owner, story.key, edit, clock.now())).toEqual({
      ok: false,
      refusal: "NotFound",
    });
  });
});

describe("an Epic's database rules", () => {
  it("refuse a Bug in an Epic and a ranked Epic, even straight in the database", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);

    const ranked = db.workItem.update({ where: { projectId_number: { projectId: people.project.id, number: 1 } }, data: { backlogRank: "0000000001" } });
    const bugInEpic = db.workItem.create({
      data: { projectId: people.project.id, number: 9, type: "bug", title: "B", createdById: people.dev.id, epicId: 1 },
    });

    await expect(ranked).rejects.toThrow();
    await expect(bugInEpic).rejects.toThrow();
    expect(epic.key).toBe("NAK-1");
  });
});

describe("placing a Story in an Epic", () => {
  it("puts a new Story in one Epic, or in none, and shows the Epic on the Story", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);

    const inEpic = await givenStory(people, { epicKey: epic.key });
    const inNone = await givenStory(people);

    expect(inEpic).toMatchObject({ epic: { key: "NAK-1", title: "Account recovery" } });
    expect(inNone).toMatchObject({ epic: null });
  });

  it("moves a Story to another Epic, out of its Epic, and back in later", async () => {
    const people = await givenProject();
    const first = await givenEpic(people);
    const second = await givenEpic(people, { title: "Billing" });
    const story = await givenStory(people, { epicKey: first.key });
    const move = async (epicKey: string | null, version: number) => {
      const edited = await rules.editStory(people.master, story.key, { ...storyContent, epicKey, version }, clock.now());
      return edited.ok ? edited.value.epic?.key ?? null : edited.refusal;
    };

    expect(await move(second.key, 1)).toBe("NAK-2");
    expect(await move(null, 2)).toBeNull();
    expect(await move(first.key, 3)).toBe("NAK-1");
    const firstEpic = await rules.showWorkItem(people.dev, first.key);
    const secondEpic = await rules.showWorkItem(people.dev, second.key);
    expect(firstEpic).toMatchObject({ value: { stories: [{ key: story.key }] } });
    expect(secondEpic).toMatchObject({ value: { stories: [] } });
  });

  it("leaves the Epic alone when an edit does not mention it", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    const story = await givenStory(people, { epicKey: epic.key });

    const edited = await rules.editStory(people.owner, story.key, { ...storyContent, title: "New title", version: 1 }, clock.now());

    expect(edited).toMatchObject({ ok: true, value: { title: "New title", epic: { key: "NAK-1" } } });
  });

  it("records each change of Epic in the Story's history", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    const story = await givenStory(people, { epicKey: epic.key });
    clock.advanceDays(1);

    const edited = await rules.editStory(people.master, story.key, { ...storyContent, epicKey: null, version: 1 }, clock.now());

    expect(story.history.map((entry) => [entry.kind, entry.oldValue, entry.newValue])).toEqual([
      ["created", null, storyContent],
      ["epic_changed", null, "NAK-1"],
    ]);
    expect(edited.ok && edited.value.history.slice(2)).toEqual([
      {
        id: expect.any(Number),
        kind: "epic_changed",
        actor: { id: people.master.id, name: "Sam Master" },
        occurredAt: clock.now().toISOString(),
        oldValue: "NAK-1",
        newValue: null,
      },
    ]);
  });

  it("refuses a key that is not an Epic of the same Project", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const other = await rules.createProject(people.admin, {
      name: "Other",
      key: "OTH",
      productOwnerId: people.owner.id,
      scrumMasterId: people.master.id,
    });
    if (!other.ok) throw new Error("setup failed");
    const foreign = await rules.createEpic(people.owner, other.value.id, epicContent, clock.now());
    if (!foreign.ok) throw new Error("setup failed");

    const inAStory = await rules.createStory(people.owner, people.project.id, { ...storyContent, epicKey: story.key }, clock.now());
    const inForeign = await rules.createStory(people.owner, people.project.id, { ...storyContent, epicKey: foreign.value.key }, clock.now());
    const inMissing = await rules.editStory(people.owner, story.key, { ...storyContent, epicKey: "NAK-99", version: 1 }, clock.now());

    expect([inAStory, inForeign, inMissing]).toEqual(Array(3).fill({ ok: false, refusal: "NotFound" }));
  });
});
