import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenActiveSprint, givenPlannedSprint, givenProject, givenReadyBug, givenReadyStory, type People, type PointValue } from "./fixtures";
import { db, resetDatabase, rules } from "./helpers";

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

// * Morning in Phnom Penh on a day of March 2026. Sprint 1 runs 14 days, from 2 to 15 March.
const march = (day: number, hour = 9) => new Date(Date.UTC(2026, 2, day, hour - 7));
const timeline = { startDate: "2026-03-02", dueDate: "2026-03-13" };

async function given<T>(step: string, result: Promise<{ ok: true; value: T } | { ok: false; refusal: string }>): Promise<T> {
  const settled = await result;
  if (!settled.ok) throw new Error(`could not ${step}: ${settled.refusal}`);
  return settled.value;
}

async function givenStartedSprint(people: People, points: PointValue[], startedAt = march(2)) {
  const sprint = await givenPlannedSprint(people);
  const keys: string[] = [];
  for (const [index, storyPoints] of points.entries()) {
    const story = await givenReadyStory(people, `Story ${index + 1}`, storyPoints);
    await given("plan", rules.addToSprint(people.master, sprint.id, story.key, { now: march(1) }));
    await given("assign", rules.assignWorkItem(people.master, story.key, people.dev.id, march(1)));
    await given("set the Timeline", rules.setTimeline(people.master, story.key, timeline, march(1)));
    keys.push(story.key);
  }
  await given("start", rules.startSprint(people.master, sprint.id, startedAt));
  return { sprint, keys: keys as [string, string, string] };
}

async function toReview(people: People, key: string, now: Date) {
  await given("begin", rules.moveWorkItem(people.dev, key, "in_progress", now));
  await given("finish", rules.moveWorkItem(people.dev, key, "in_review", now));
}

async function accept(people: People, key: string, now: Date) {
  await toReview(people, key, now);
  await given("accept", rules.acceptWorkItem(people.owner, key, now));
}

async function burndownOf(people: People, sprintId: number, now: Date) {
  return given("read the Burndown", rules.showBurndown(people.dev, sprintId, now));
}

// * The remaining points by day of the month, for the days that have a value.
const remaining = (burndown: Awaited<ReturnType<typeof burndownOf>>) =>
  Object.fromEntries(burndown.days.flatMap((day) => (day.remaining === null ? [] : [[day.date.slice(5), day.remaining]])));

describe("the Burndown of a Sprint", () => {
  it("drops only when the Product Owner accepts, not when work is finished or in review", async () => {
    const people = await givenProject();
    const { sprint, keys } = await givenStartedSprint(people, [5, 3]);
    await toReview(people, keys[0], march(3));
    await given("accept", rules.acceptWorkItem(people.owner, keys[0], march(4)));

    expect(remaining(await burndownOf(people, sprint.id, march(5)))).toEqual({
      "03-02": 8,
      "03-03": 8,
      "03-04": 3,
      "03-05": 3,
    });
  });

  it("rises when an item is added and drops when one is removed", async () => {
    const people = await givenProject();
    const { sprint, keys } = await givenStartedSprint(people, [5, 3]);
    const urgent = await givenReadyBug(people, "Payments fail", 8);
    await given("add", rules.addToSprint(people.master, sprint.id, urgent.key, { now: march(3), assigneeId: people.dev.id, timeline }));
    await given("remove", rules.removeFromSprint(people.master, sprint.id, keys[1], march(4)));

    expect(remaining(await burndownOf(people, sprint.id, march(4)))).toEqual({ "03-02": 8, "03-03": 16, "03-04": 13 });
  });

  it("counts an item that leaves and comes back only while it is in the Sprint", async () => {
    const people = await givenProject();
    const { sprint, keys } = await givenStartedSprint(people, [5, 3]);
    await given("remove", rules.removeFromSprint(people.master, sprint.id, keys[1], march(3)));
    await given("add back", rules.addToSprint(people.master, sprint.id, keys[1], { now: march(5), assigneeId: people.dev.id, timeline }));

    expect(remaining(await burndownOf(people, sprint.id, march(5)))).toEqual({ "03-02": 8, "03-03": 5, "03-04": 5, "03-05": 8 });
  });

  it("moves by the difference when Story Points change during the Sprint", async () => {
    const people = await givenProject();
    const { sprint, keys } = await givenStartedSprint(people, [5, 3]);
    await given("re-estimate", rules.setStoryPoints(people.master, keys[0], 13, march(3)));
    await given("re-estimate", rules.setStoryPoints(people.master, keys[0], 2, march(5)));

    expect(remaining(await burndownOf(people, sprint.id, march(5)))).toEqual({ "03-02": 8, "03-03": 16, "03-04": 16, "03-05": 5 });
  });

  it("keeps unfinished items as remaining when the Sprint closes, and stops at the closing day", async () => {
    const people = await givenProject();
    const { sprint, keys } = await givenStartedSprint(people, [5, 3, 2]);
    const next = await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    await accept(people, keys[0], march(3));
    await toReview(people, keys[1], march(4));
    const destinations = [{ key: keys[1], sprintId: next.id }, { key: keys[2], sprintId: null }];
    await given("close", rules.closeSprint(people.master, sprint.id, destinations, march(5)));
    await given("re-estimate later on the closing day", rules.setStoryPoints(people.master, keys[1], 13, march(5, 15)));

    const burndown = await burndownOf(people, sprint.id, march(20));

    expect(remaining(burndown)).toEqual({ "03-02": 10, "03-03": 5, "03-04": 5, "03-05": 5 });
    expect(burndown.days.map((day) => day.date)).toHaveLength(14);
  });

  it("widens to the day a Sprint was closed after its end date", async () => {
    const people = await givenProject();
    const { sprint, keys } = await givenStartedSprint(people, [5, 3]);
    await accept(people, keys[0], march(16));
    await given("close", rules.closeSprint(people.master, sprint.id, [{ key: keys[1], sprintId: null }], march(17)));

    const { days } = await burndownOf(people, sprint.id, march(20));

    expect(days.at(-1)).toEqual({ date: "2026-03-17", remaining: 3, ideal: null });
    expect(days.slice(-4).map((day) => day.remaining)).toEqual([8, 8, 3, 3]);
  });

  it("draws an active Sprint past its end date up to today", async () => {
    const people = await givenProject();
    const { sprint } = await givenStartedSprint(people, [5]);

    const { days } = await burndownOf(people, sprint.id, march(18));

    expect(days.at(-1)).toEqual({ date: "2026-03-18", remaining: 5, ideal: null });
  });

  it("includes the days before the start date when the Sprint was started early", async () => {
    const people = await givenProject();
    const { sprint } = await givenStartedSprint(people, [13], march(1));

    const { days } = await burndownOf(people, sprint.id, march(2));

    expect(days.slice(0, 3)).toEqual([
      { date: "2026-03-01", remaining: 13, ideal: null },
      { date: "2026-03-02", remaining: 13, ideal: 13 },
      { date: "2026-03-03", remaining: null, ideal: 12 },
    ]);
  });

  it("has no remaining points for the days before a late start", async () => {
    const people = await givenProject();
    const { sprint } = await givenStartedSprint(people, [5], march(4));

    expect(remaining(await burndownOf(people, sprint.id, march(5)))).toEqual({ "03-04": 5, "03-05": 5 });
  });

  it("starts each day at midnight in Phnom Penh", async () => {
    const people = await givenProject();
    const { sprint, keys } = await givenStartedSprint(people, [5, 3]);
    await accept(people, keys[0], new Date("2026-03-03T16:59:00.000Z"));
    await accept(people, keys[1], new Date("2026-03-03T17:00:00.000Z"));

    expect(remaining(await burndownOf(people, sprint.id, march(4)))).toEqual({ "03-02": 8, "03-03": 3, "03-04": 0 });
  });

  it("draws the ideal line from the points at the start to zero on the end date, ignoring Scope Changes", async () => {
    const people = await givenProject();
    const { sprint, keys } = await givenStartedSprint(people, [8, 5]);
    await given("re-estimate on the first day", rules.setStoryPoints(people.master, keys[0], 13, march(2, 10)));
    await given("remove", rules.removeFromSprint(people.master, sprint.id, keys[1], march(2, 11)));

    const { days } = await burndownOf(people, sprint.id, march(3));

    expect(days.map((day) => day.ideal)).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it("runs the ideal line of a one-day Sprint from the starting points to zero on that day", async () => {
    const people = await givenProject(1);
    const sprint = await givenActiveSprint(people, { startDate: "2026-03-01" });

    const { days } = await burndownOf(people, sprint.id, march(1));

    expect(days).toEqual([{ date: "2026-03-01", remaining: 5, ideal: 0, idealFrom: 5 }]);
  });

  it("is read by every member and by an Administrator, and refused to anyone outside the Project", async () => {
    const people = await givenProject();
    const { sprint } = await givenStartedSprint(people, [5]);

    for (const person of [people.owner, people.master, people.dev, people.admin]) {
      expect(await rules.showBurndown(person, sprint.id, march(3))).toMatchObject({ ok: true });
    }
    expect(await rules.showBurndown(people.outsider, sprint.id, march(3))).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.showBurndown(people.dev, 999, march(3))).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("is refused for a planned Sprint", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);

    expect(await rules.showBurndown(people.dev, sprint.id, march(3))).toEqual({ ok: false, refusal: "SprintNotStarted" });
  });
});
