import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenReadyBug, givenReadyStory, givenStoryInSprint, givenTask, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const week = { startDate: "2026-03-02", dueDate: "2026-03-06" };

type Kind = "assignee_changed" | "timeline_changed" | "story_points_changed" | "blocked" | "unblocked";

const sprintsOf = async (kind: Kind, key?: string) =>
  (
    await db.historyEvent.findMany({
      where: { kind, ...(key ? { workItem: { number: Number(key.split("-")[1]) } } : {}) },
      orderBy: { id: "asc" },
    })
  ).map((event) => event.sprintId);

async function givenStoryInPlannedSprint(people: People) {
  const sprint = await givenPlannedSprint(people);
  const story = await givenStoryInSprint(people, sprint.id);
  return { sprint, story };
}

describe("the Sprint on a History Event", () => {
  it("is the Sprint of the item for an Assignee change and a Timeline change, and a Task uses its Story's Sprint", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenStoryInPlannedSprint(people);
    const task = await givenTask(people, story.key);

    await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());
    await rules.setTimeline(people.master, story.key, week, clock.now());
    await rules.assignWorkItem(people.master, task.key, people.dev.id, clock.now());
    await rules.setTimeline(people.master, task.key, week, clock.now());

    expect(await sprintsOf("assignee_changed")).toEqual([sprint.id, sprint.id]);
    expect(await sprintsOf("timeline_changed")).toEqual([sprint.id, sprint.id]);
  });

  it("is empty for an item that is in no Sprint", async () => {
    const people = await givenProject();
    const story = await givenReadyStory(people);

    await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());

    expect(await sprintsOf("assignee_changed")).toEqual([null]);
  });

  it("is the Sprint of the item for a Story Points change, and empty in the Backlog", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenStoryInPlannedSprint(people);
    const backlog = await givenReadyBug(people);

    await rules.setStoryPoints(people.master, story.key, 8, clock.now());
    await rules.setStoryPoints(people.master, backlog.key, 8, clock.now());

    expect((await sprintsOf("story_points_changed", story.key)).at(-1)).toBe(sprint.id);
    expect((await sprintsOf("story_points_changed", backlog.key)).at(-1)).toBeNull();
  });

  it("is the active Sprint for Blocked and unblocked", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenStoryInPlannedSprint(people);
    await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());
    await rules.setTimeline(people.master, story.key, week, clock.now());
    await rules.startSprint(people.master, sprint.id, clock.now());

    await rules.markBlocked(people.dev, story.key, "Waiting for the staging server", clock.now());
    await rules.removeBlocked(people.dev, story.key, clock.now());

    expect(await sprintsOf("blocked")).toEqual([sprint.id]);
    expect(await sprintsOf("unblocked")).toEqual([sprint.id]);
  });

  it("is the Sprint that takes an item added after the start, for its Assignee and Timeline events too", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenStoryInPlannedSprint(people);
    await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());
    await rules.setTimeline(people.master, story.key, week, clock.now());
    await rules.startSprint(people.master, sprint.id, clock.now());
    const urgent = await givenReadyBug(people);

    await rules.addToSprint(people.master, sprint.id, urgent.key, { now: clock.now(), assigneeId: people.tester.id, timeline: week });

    expect(await sprintsOf("assignee_changed", urgent.key)).toEqual([sprint.id]);
    expect(await sprintsOf("timeline_changed", urgent.key)).toEqual([sprint.id]);
  });
});
