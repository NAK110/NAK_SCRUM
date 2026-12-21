import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClock, db, resetDatabase, rules } from "./helpers";
import { givenProject, type People } from "./fixtures";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const storyContent = { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] };
const bugContent = { title: "Sign in does nothing", description: "On Safari.", stepsToReproduce: "Click Sign in" };

async function givenStory(people: People) {
  const created = await rules.createStory(people.owner, people.project.id, storyContent, clock.now());
  if (!created.ok) throw new Error(`could not create the Story: ${created.refusal}`);
  return created.value;
}

async function givenBug(people: People) {
  const created = await rules.createBug(people.dev, people.project.id, bugContent, clock.now());
  if (!created.ok) throw new Error(`could not create the Bug: ${created.refusal}`);
  return created.value;
}

describe("setting Story Points", () => {
  it("lets the Scrum Master estimate a Story and a Bug, and shows the estimate on each page", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const bug = await givenBug(people);

    const estimatedStory = await rules.setStoryPoints(people.master, story.key, 5, clock.now());
    const estimatedBug = await rules.setStoryPoints(people.master, bug.key, 13, clock.now());
    const asDev = await rules.showWorkItem(people.dev, story.key);

    expect(story).toMatchObject({ storyPoints: null });
    expect(estimatedStory).toMatchObject({ ok: true, value: { type: "story", key: "NAK-1", storyPoints: 5 } });
    expect(estimatedBug).toMatchObject({ ok: true, value: { type: "bug", key: "NAK-2", storyPoints: 13 } });
    expect(asDev).toMatchObject({ ok: true, value: { storyPoints: 5, canSetStoryPoints: false } });
    expect(estimatedStory).toMatchObject({ value: { canSetStoryPoints: true } });
  });

  it("records each change in the history, and nothing when the value stays the same", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    await rules.setStoryPoints(people.master, story.key, 3, clock.now());
    clock.advanceDays(1);
    await rules.setStoryPoints(people.master, story.key, 3, clock.now());
    const changed = await rules.setStoryPoints(people.master, story.key, 8, clock.now());

    expect(changed.ok && changed.value.history.slice(1)).toEqual([
      expect.objectContaining({ kind: "story_points_changed", oldValue: null, newValue: 3 }),
      {
        id: expect.any(Number),
        kind: "story_points_changed",
        actor: { id: people.master.id, name: "Sam Master" },
        occurredAt: clock.now().toISOString(),
        oldValue: 3,
        newValue: 8,
      },
    ]);
  });

  it("keeps the version, so an editor with the page open can still save", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    await rules.setStoryPoints(people.master, story.key, 2, clock.now());
    const edited = await rules.editStory(people.owner, story.key, { ...storyContent, title: "New title", version: 1 }, clock.now());

    expect(edited).toMatchObject({ ok: true, value: { title: "New title", storyPoints: 2 } });
  });

  it("refuses everyone but the Scrum Master", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const set = (actor: People["owner"]) => rules.setStoryPoints(actor, story.key, 5, clock.now());

    expect(await set(people.owner)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await set(people.dev)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await set(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await set(people.admin)).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("refuses an Epic, a Task, and a key that does not exist", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const epic = await rules.createEpic(people.owner, people.project.id, { title: "E", description: "" }, clock.now());
    const task = await rules.createTask(people.dev, story.key, { title: "T", description: "" }, clock.now());
    if (!epic.ok || !task.ok) throw new Error("setup failed");

    expect(await rules.setStoryPoints(people.master, epic.value.key, 5, clock.now())).toEqual({
      ok: false,
      refusal: "OnlyStoriesAndBugsHaveStoryPoints",
    });
    expect(await rules.setStoryPoints(people.master, task.value.key, 5, clock.now())).toEqual({
      ok: false,
      refusal: "OnlyStoriesAndBugsHaveStoryPoints",
    });
    expect(await rules.setStoryPoints(people.master, "NAK-99", 5, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("the database's Story Points rules", () => {
  it("refuse a value outside 1, 2, 3, 5, 8, 13 and Story Points on an Epic, even straight in the database", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const epic = await rules.createEpic(people.owner, people.project.id, { title: "E", description: "" }, clock.now());
    if (!epic.ok) throw new Error("setup failed");
    const setOnRow = (number: number, storyPoints: number) =>
      db.workItem.update({ where: { projectId_number: { projectId: people.project.id, number } }, data: { storyPoints } });

    await expect(setOnRow(1, 4)).rejects.toThrow();
    await expect(setOnRow(1, 0)).rejects.toThrow();
    await expect(setOnRow(2, 5)).rejects.toThrow();
    await expect(setOnRow(1, 13)).resolves.toMatchObject({ storyPoints: 13 });
    expect(story.key).toBe("NAK-1");
  });
});
