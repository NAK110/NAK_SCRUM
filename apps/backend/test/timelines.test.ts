import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenReadyBug, givenReadyStory, givenStoryInSprint, givenTask, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const timeline = (startDate: string, dueDate: string) => ({ startDate, dueDate });

async function givenStoryWithTask(people: People) {
  const sprint = await givenPlannedSprint(people);
  const story = await givenStoryInSprint(people, sprint.id);
  const task = await givenTask(people, story.key);
  return { sprint, story, task };
}

describe("setting a Timeline", () => {
  it("lets the Scrum Master give a Story and a Bug in a Sprint a start date and a due date inside it", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenStoryInSprint(people, sprint.id);
    const bug = await givenReadyBug(people);
    await rules.addToSprint(people.master, sprint.id, bug.key, { now: clock.now() });

    const storyResult = await rules.setTimeline(people.master, story.key, timeline("2026-03-02", "2026-03-06"), clock.now());
    const bugResult = await rules.setTimeline(people.master, bug.key, timeline("2026-03-09", "2026-03-15"), clock.now());

    expect(storyResult).toMatchObject({ ok: true, value: { type: "story", timeline: timeline("2026-03-02", "2026-03-06") } });
    expect(bugResult).toMatchObject({ ok: true, value: { type: "bug", timeline: timeline("2026-03-09", "2026-03-15") } });
    expect(await rules.showWorkItem(people.dev, story.key)).toMatchObject({
      ok: true,
      value: { timeline: timeline("2026-03-02", "2026-03-06"), canAssign: false },
    });
  });

  it("accepts dates on the first and last day of the Sprint, and a one-day Timeline", async () => {
    const people = await givenProject();
    const { story, task } = await givenStoryWithTask(people);

    const wholeSprint = await rules.setTimeline(people.master, story.key, timeline("2026-03-02", "2026-03-15"), clock.now());
    const oneDay = await rules.setTimeline(people.master, task.key, timeline("2026-03-15", "2026-03-15"), clock.now());

    expect(wholeSprint.ok).toBe(true);
    expect(oneDay).toMatchObject({ ok: true, value: { timeline: timeline("2026-03-15", "2026-03-15") } });
  });

  it("refuses a date outside the Sprint, and a start date after the due date", async () => {
    const people = await givenProject();
    const { story } = await givenStoryWithTask(people);
    const set = (startDate: string, dueDate: string) => rules.setTimeline(people.master, story.key, { startDate, dueDate }, clock.now());

    expect(await set("2026-03-01", "2026-03-05")).toEqual({ ok: false, refusal: "TimelineOutsideSprint" });
    expect(await set("2026-03-10", "2026-03-16")).toEqual({ ok: false, refusal: "TimelineOutsideSprint" });
    expect(await set("2026-03-06", "2026-03-05")).toEqual({ ok: false, refusal: "TimelineOutOfOrder" });
  });

  it("refuses an item that isn't in a Sprint, an Epic, and an Archived item", async () => {
    const people = await givenProject();
    await givenPlannedSprint(people);
    const inBacklog = await givenReadyBug(people);
    const archived = await givenReadyStory(people, "Archived one");
    await rules.archiveWorkItem(people.master, archived.key, clock.now());
    const epic = await rules.createEpic(people.owner, people.project.id, { title: "Accounts", description: "" }, clock.now());
    const set = (key: string) => rules.setTimeline(people.master, key, timeline("2026-03-02", "2026-03-06"), clock.now());

    expect(await set(inBacklog.key)).toEqual({ ok: false, refusal: "ItemHasNoSprint" });
    expect(await set(archived.key)).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(epic.ok && (await set(epic.value.key))).toEqual({ ok: false, refusal: "ItemHasNoSprint" });
  });

  it("refuses everyone but the Scrum Master, as ADR 0001 records", async () => {
    const people = await givenProject();
    const { story } = await givenStoryWithTask(people);
    const set = (actor: People["owner"]) => rules.setTimeline(actor, story.key, timeline("2026-03-02", "2026-03-06"), clock.now());

    expect(await set(people.owner)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await set(people.dev)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await set(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.setTimeline(people.master, "NAK-99", timeline("2026-03-02", "2026-03-06"), clock.now())).toEqual({
      ok: false,
      refusal: "NotFound",
    });
  });

  it("records each change in the history, and nothing when the dates stay the same", async () => {
    const people = await givenProject();
    const { story } = await givenStoryWithTask(people);

    await rules.setTimeline(people.master, story.key, timeline("2026-03-02", "2026-03-06"), clock.now());
    await rules.setTimeline(people.master, story.key, timeline("2026-03-02", "2026-03-06"), clock.now());
    const changed = await rules.setTimeline(people.master, story.key, timeline("2026-03-03", "2026-03-10"), clock.now());

    expect(changed.ok && changed.value.history.filter((event) => event.kind === "timeline_changed")).toEqual([
      expect.objectContaining({ oldValue: null, newValue: timeline("2026-03-02", "2026-03-06") }),
      expect.objectContaining({
        actor: { id: people.master.id, name: "Sam Master" },
        oldValue: timeline("2026-03-02", "2026-03-06"),
        newValue: timeline("2026-03-03", "2026-03-10"),
      }),
    ]);
  });
});

describe("a Task's Timeline", () => {
  it("must be inside its Story's Timeline", async () => {
    const people = await givenProject();
    const { story, task } = await givenStoryWithTask(people);
    await rules.setTimeline(people.master, story.key, timeline("2026-03-04", "2026-03-10"), clock.now());
    const set = (startDate: string, dueDate: string) => rules.setTimeline(people.master, task.key, { startDate, dueDate }, clock.now());

    expect(await set("2026-03-04", "2026-03-10")).toMatchObject({ ok: true });
    expect(await set("2026-03-05", "2026-03-06")).toMatchObject({ ok: true, value: { timeline: timeline("2026-03-05", "2026-03-06") } });
    expect(await set("2026-03-03", "2026-03-06")).toEqual({ ok: false, refusal: "TimelineOutsideStory" });
    expect(await set("2026-03-05", "2026-03-11")).toEqual({ ok: false, refusal: "TimelineOutsideStory" });
  });

  it("can't be set before its Story has a Timeline", async () => {
    const people = await givenProject();
    const { task } = await givenStoryWithTask(people);

    const result = await rules.setTimeline(people.master, task.key, timeline("2026-03-04", "2026-03-05"), clock.now());

    expect(result).toEqual({ ok: false, refusal: "StoryHasNoTimeline" });
  });

  it("blocks a change to the Story's Timeline that leaves a Task outside it, and names the Task", async () => {
    const people = await givenProject();
    const { story, task } = await givenStoryWithTask(people);
    const other = await givenTask(people, story.key, "Inside either way");
    await rules.setTimeline(people.master, story.key, timeline("2026-03-02", "2026-03-10"), clock.now());
    await rules.setTimeline(people.master, task.key, timeline("2026-03-03", "2026-03-09"), clock.now());
    await rules.setTimeline(people.master, other.key, timeline("2026-03-05", "2026-03-06"), clock.now());

    const shorter = await rules.setTimeline(people.master, story.key, timeline("2026-03-04", "2026-03-10"), clock.now());
    const wider = await rules.setTimeline(people.master, story.key, timeline("2026-03-02", "2026-03-12"), clock.now());

    expect(shorter).toEqual({ ok: false, refusal: "TimelineExcludesTasks", details: { conflicts: [task.key] } });
    expect(wider).toMatchObject({ ok: true, value: { timeline: timeline("2026-03-02", "2026-03-12") } });
  });
});

describe("taking an item out of a planned Sprint", () => {
  it("clears its Timeline and its Tasks' Timelines, and keeps the Assignees", async () => {
    const people = await givenProject();
    const { sprint, story, task } = await givenStoryWithTask(people);
    await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());
    await rules.setTimeline(people.master, story.key, timeline("2026-03-02", "2026-03-10"), clock.now());
    await rules.setTimeline(people.master, task.key, timeline("2026-03-03", "2026-03-04"), clock.now());

    await rules.removeFromSprint(people.master, sprint.id, story.key, clock.now());

    expect(await rules.showWorkItem(people.dev, story.key)).toMatchObject({
      ok: true,
      value: { timeline: null, assignee: { id: people.dev.id }, tasks: [{ key: task.key, timeline: null }] },
    });
    const cleared = await rules.showWorkItem(people.dev, story.key);
    expect(cleared.ok && cleared.value.history.filter((event) => event.kind === "timeline_changed")).toEqual([
      expect.objectContaining({ newValue: timeline("2026-03-02", "2026-03-10") }),
      expect.objectContaining({ oldValue: timeline("2026-03-02", "2026-03-10"), newValue: null }),
    ]);
  });
});

describe("moving an item to another planned Sprint", () => {
  it("clears its Timeline and its Tasks' Timelines, keeps the Assignees, and records the clearing in the new Sprint", async () => {
    const people = await givenProject();
    const { story, task } = await givenStoryWithTask(people);
    const second = await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());
    await rules.setTimeline(people.master, story.key, timeline("2026-03-02", "2026-03-10"), clock.now());
    await rules.setTimeline(people.master, task.key, timeline("2026-03-03", "2026-03-04"), clock.now());

    const moved = await rules.addToSprint(people.master, second.id, story.key, { now: clock.now() });

    expect(moved).toMatchObject({ ok: true, value: { id: second.id, items: [{ key: story.key, timeline: null, tasks: [{ key: task.key, timeline: null }] }] } });
    expect(await rules.showWorkItem(people.dev, story.key)).toMatchObject({ ok: true, value: { assignee: { id: people.dev.id } } });
    const events = await db.historyEvent.findMany({ where: { kind: "timeline_changed" }, orderBy: { id: "asc" } });
    const cleared = events.filter((event) => event.newValue === null);
    expect(cleared.map((event) => event.sprintId)).toEqual([second.id, second.id]);
  });
});
