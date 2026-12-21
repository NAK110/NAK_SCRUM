import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClock, db, resetDatabase, rules } from "./helpers";
import { givenProject, type People } from "./fixtures";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const storyContent = { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] };

async function givenStory(people: People, overrides: Partial<typeof storyContent & { epicKey: string | null }> = {}) {
  const created = await rules.createStory(people.owner, people.project.id, { ...storyContent, ...overrides }, clock.now());
  if (!created.ok) throw new Error(`could not create the Story: ${created.refusal}`);
  return created.value;
}

describe("archiving a Story", () => {
  it("lets the Product Owner archive a Story, which leaves the Backlog but still opens, marked Archived", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    await givenStory(people, { title: "Keep me" });

    const archived = await rules.archiveWorkItem(people.owner, story.key, clock.now());
    const backlog = await rules.showBacklog(people.owner, people.project.id);
    const opened = await rules.showWorkItem(people.dev, story.key);

    expect(archived).toMatchObject({ ok: true, value: { type: "story", key: "NAK-1", archived: true, canEdit: false, canArchive: false } });
    expect(backlog).toMatchObject({ ok: true, value: { items: [{ key: "NAK-2" }] } });
    expect(opened).toMatchObject({ ok: true, value: { archived: true, canEdit: false, canAddTask: false, title: storyContent.title } });
  });
});

async function givenTask(people: People, storyKey: string, title = "Write the email") {
  const created = await rules.createTask(people.master, storyKey, { title, description: "" }, clock.now());
  if (!created.ok) throw new Error(`could not create the Task: ${created.refusal}`);
  return created.value;
}

async function givenEpic(people: People) {
  const created = await rules.createEpic(people.owner, people.project.id, { title: "Account recovery", description: "" }, clock.now());
  if (!created.ok) throw new Error(`could not create the Epic: ${created.refusal}`);
  return created.value;
}

async function givenBug(people: People) {
  const created = await rules.createBug(people.dev, people.project.id, { title: "Sign in fails", description: "", stepsToReproduce: "Click" }, clock.now());
  if (!created.ok) throw new Error(`could not report the Bug: ${created.refusal}`);
  return created.value;
}

describe("who may archive", () => {
  it("lets the Product Owner and the Scrum Master archive an Epic, a Story, and a Bug", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    const story = await givenStory(people);
    const bug = await givenBug(people);

    expect(await rules.archiveWorkItem(people.owner, epic.key, clock.now())).toMatchObject({ ok: true, value: { archived: true } });
    expect(await rules.archiveWorkItem(people.master, story.key, clock.now())).toMatchObject({ ok: true, value: { archived: true } });
    expect(await rules.archiveWorkItem(people.owner, bug.key, clock.now())).toMatchObject({ ok: true, value: { archived: true } });
  });

  it("refuses a Team Member, an outsider, and an Administrator outside the Project, and shows them no archive button", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const archive = (actor: People["dev"]) => rules.archiveWorkItem(actor, story.key, clock.now());

    expect(await archive(people.dev)).toEqual({ ok: false, refusal: "NotProductOwnerOrScrumMaster" });
    expect(await archive(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await archive(people.admin)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.showWorkItem(people.dev, story.key)).toMatchObject({ ok: true, value: { canArchive: false, archived: false } });
    expect(await rules.showWorkItem(people.owner, story.key)).toMatchObject({ ok: true, value: { canArchive: true } });
    expect(await rules.archiveWorkItem(people.owner, "NAK-99", clock.now())).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("lets only the Scrum Master archive a Task", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);

    expect(await rules.archiveWorkItem(people.owner, task.key, clock.now())).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.archiveWorkItem(people.dev, task.key, clock.now())).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.showWorkItem(people.owner, task.key)).toMatchObject({ ok: true, value: { canArchive: false } });
    expect(await rules.showWorkItem(people.master, task.key)).toMatchObject({ ok: true, value: { canArchive: true } });
    expect(await rules.archiveWorkItem(people.master, task.key, clock.now())).toMatchObject({ ok: true, value: { type: "task", archived: true } });
  });

  it("refuses to archive an item twice", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    await rules.archiveWorkItem(people.owner, story.key, clock.now());

    expect(await rules.archiveWorkItem(people.owner, story.key, clock.now())).toEqual({ ok: false, refusal: "ItemArchived" });
  });
});

describe("what archiving takes with it", () => {
  it("archives a Story's Tasks with it, and a Task archived alone leaves its Story's list", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const first = await givenTask(people, story.key, "First");
    await givenTask(people, story.key, "Second");

    await rules.archiveWorkItem(people.master, first.key, clock.now());
    expect(await rules.showWorkItem(people.dev, story.key)).toMatchObject({ ok: true, value: { tasks: [{ key: "NAK-3" }] } });

    await rules.archiveWorkItem(people.owner, story.key, clock.now());
    expect(await rules.showWorkItem(people.dev, story.key)).toMatchObject({ ok: true, value: { tasks: [{ key: "NAK-2" }, { key: "NAK-3" }] } });
    expect(await rules.showWorkItem(people.dev, "NAK-3")).toMatchObject({ ok: true, value: { archived: true, canEdit: false } });
  });

  it("refuses to archive an Epic that still has Stories, then archives it once they are archived", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    const story = await givenStory(people, { epicKey: epic.key });

    expect(await rules.archiveWorkItem(people.owner, epic.key, clock.now())).toEqual({ ok: false, refusal: "EpicHasStories" });

    await rules.archiveWorkItem(people.owner, story.key, clock.now());
    expect(await rules.archiveWorkItem(people.owner, epic.key, clock.now())).toMatchObject({ ok: true, value: { archived: true } });
  });

  it("removes archived items from the Backlog and the Epic list, and never reuses their keys", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    const story = await givenStory(people, { epicKey: epic.key });
    const bug = await givenBug(people);
    await rules.archiveWorkItem(people.owner, story.key, clock.now());
    await rules.archiveWorkItem(people.owner, bug.key, clock.now());

    const backlog = await rules.showBacklog(people.dev, people.project.id);
    expect(backlog).toMatchObject({ ok: true, value: { items: [], epics: [{ key: epic.key }] } });
    expect(await rules.showWorkItem(people.dev, epic.key)).toMatchObject({ ok: true, value: { stories: [] } });

    await rules.archiveWorkItem(people.owner, epic.key, clock.now());
    expect(await rules.showBacklog(people.dev, people.project.id)).toMatchObject({ ok: true, value: { epics: [] } });
    expect(await givenStory(people)).toMatchObject({ key: "NAK-4" });
  });
});

describe("an archived item can't be changed", () => {
  it("refuses edits, new Tasks, and a new Story in an archived Epic", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);
    const bug = await givenBug(people);
    for (const key of [epic.key, story.key, bug.key]) await rules.archiveWorkItem(people.owner, key, clock.now());
    const content = { title: "New title", description: "", acceptanceCriteria: [] as string[] };

    expect(await rules.editStory(people.owner, story.key, { ...content, version: 2 }, clock.now())).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(await rules.editEpic(people.owner, epic.key, { title: "New", description: "", version: 2 }, clock.now())).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(await rules.editBug(people.owner, bug.key, { title: "New", description: "", stepsToReproduce: "x", version: 2 }, clock.now())).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(await rules.editTask(people.master, task.key, { title: "New", description: "", version: 2 }, clock.now())).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(await rules.createTask(people.master, story.key, { title: "Late", description: "" }, clock.now())).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(await rules.createStory(people.owner, people.project.id, { ...content, title: "In archived Epic", epicKey: epic.key }, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("the history of archiving", () => {
  it("records who archived each item and when, for a Story and for each of its Tasks", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    await givenTask(people, story.key);

    await rules.archiveWorkItem(people.owner, story.key, clock.now());

    const expected = [{ kind: "archived", actor: { id: people.owner.id, name: "Olga Owner" }, occurredAt: clock.now().toISOString() }];
    for (const key of [story.key, "NAK-2"]) {
      const opened = await rules.showWorkItem(people.dev, key);
      expect(opened).toMatchObject({ ok: true, value: { history: expect.arrayContaining([expect.objectContaining(expected[0]!)]) } });
    }
  });
});
