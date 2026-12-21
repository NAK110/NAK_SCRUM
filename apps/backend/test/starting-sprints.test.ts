import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenReadyBug, givenReadyStory, givenStoryInSprint, givenTask, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const timeline = (startDate: string, dueDate: string) => ({ startDate, dueDate });

async function givenPlannedStory(people: People, sprintId: number, title: string, dates = timeline("2026-03-02", "2026-03-06")) {
  const story = await givenStoryInSprint(people, sprintId, title);
  await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());
  const set = await rules.setTimeline(people.master, story.key, dates, clock.now());
  if (!set.ok) throw new Error(`could not set the Timeline: ${set.refusal}`);
  return story;
}

describe("changing a planned Sprint's dates", () => {
  const moved = { name: "Sprint 1", goal: "Let people recover accounts", startDate: "2026-03-09" };

  it("moves the Sprint when every Timeline still fits", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    await givenPlannedStory(people, sprint.id, "Fits both", timeline("2026-03-09", "2026-03-12"));

    const edited = await rules.editSprint(people.master, sprint.id, moved);

    expect(edited).toMatchObject({ ok: true, value: { startDate: "2026-03-09", endDate: "2026-03-22" } });
  });

  it("refuses a move that leaves a Timeline outside the Sprint, names the items, and changes nothing", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const early = await givenPlannedStory(people, sprint.id, "Starts early", timeline("2026-03-02", "2026-03-06"));
    await givenPlannedStory(people, sprint.id, "Fits", timeline("2026-03-10", "2026-03-12"));
    const noTimeline = await givenStoryInSprint(people, sprint.id, "No Timeline yet");

    const edited = await rules.editSprint(people.master, sprint.id, moved);

    expect(noTimeline.key).not.toBe(early.key);
    expect(edited).toEqual({ ok: false, refusal: "SprintDatesExcludeTimelines", details: { conflicts: [early.key] } });
    expect(await rules.listSprints(people.dev, people.project.id)).toMatchObject({
      ok: true,
      value: { sprints: [{ startDate: "2026-03-02", endDate: "2026-03-15" }] },
    });
  });

  it("still lets the name and goal change when the dates stay", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    await givenPlannedStory(people, sprint.id, "Anywhere");

    const edited = await rules.editSprint(people.master, sprint.id, { name: "Renamed", goal: "New goal", startDate: "2026-03-02" });

    expect(edited).toMatchObject({ ok: true, value: { name: "Renamed", startDate: "2026-03-02" } });
  });
});

describe("starting a Sprint", () => {
  it("makes the Sprint active once every Story and Bug has an Assignee and a Timeline", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenPlannedStory(people, sprint.id, "A Story");
    await givenTask(people, story.key);
    const bug = await givenReadyBug(people);
    await rules.addToSprint(people.master, sprint.id, bug.key, { now: clock.now() });
    await rules.assignWorkItem(people.master, bug.key, people.tester.id, clock.now());
    await rules.setTimeline(people.master, bug.key, timeline("2026-03-09", "2026-03-10"), clock.now());

    const started = await rules.startSprint(people.master, sprint.id, clock.now());

    expect(started).toMatchObject({ ok: true, value: { id: sprint.id, state: "active", items: [{ key: story.key }, { key: bug.key }] } });
    expect(await db.sprint.findUniqueOrThrow({ where: { id: sprint.id } })).toMatchObject({ state: "active", startedAt: clock.now() });
  });

  it("doesn't need the Tasks to have an Assignee or a Timeline", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenPlannedStory(people, sprint.id, "A Story");
    await givenTask(people, story.key);

    expect(await rules.startSprint(people.master, sprint.id, clock.now())).toMatchObject({ ok: true, value: { state: "active" } });
  });

  it("is refused until every Story and Bug has an Assignee and a Timeline, and lists what each one lacks", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const complete = await givenPlannedStory(people, sprint.id, "Complete");
    const noAssignee = await givenStoryInSprint(people, sprint.id, "No Assignee");
    await rules.setTimeline(people.master, noAssignee.key, timeline("2026-03-02", "2026-03-03"), clock.now());
    const noTimeline = await givenStoryInSprint(people, sprint.id, "No Timeline");
    await rules.assignWorkItem(people.master, noTimeline.key, people.dev.id, clock.now());
    const neither = await givenReadyBug(people);
    await rules.addToSprint(people.master, sprint.id, neither.key, { now: clock.now() });

    const started = await rules.startSprint(people.master, sprint.id, clock.now());

    expect(complete.key).toBeDefined();
    expect(started).toEqual({
      ok: false,
      refusal: "SprintItemsIncomplete",
      details: {
        incomplete: [
          { key: noAssignee.key, title: "No Assignee", missing: ["assignee"] },
          { key: noTimeline.key, title: "No Timeline", missing: ["timeline"] },
          { key: neither.key, title: "Sign in does nothing", missing: ["assignee", "timeline"] },
        ],
      },
    });
    expect(await db.sprint.findUniqueOrThrow({ where: { id: sprint.id } })).toMatchObject({ state: "planned", startedAt: null });
  });

  it("is refused for a Timeline that lies outside the Sprint, as a safety net", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    await givenPlannedStory(people, sprint.id, "Fits");
    const stray = await givenPlannedStory(people, sprint.id, "Stray");
    await db.workItem.update({ where: { id: (await db.workItem.findFirstOrThrow({ where: { title: "Stray" } })).id }, data: { startDate: new Date("2026-02-20"), dueDate: new Date("2026-02-22") } });

    const started = await rules.startSprint(people.master, sprint.id, clock.now());

    expect(started).toEqual({
      ok: false,
      refusal: "SprintItemsIncomplete",
      details: { incomplete: [{ key: stray.key, title: "Stray", missing: ["timeline"] }] },
    });
    expect(await db.sprint.findUniqueOrThrow({ where: { id: sprint.id } })).toMatchObject({ state: "planned" });
  });

  it("is refused for an Assignee who is no longer an active Team Member, and lists the item", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const removed = await givenPlannedStory(people, sprint.id, "Removed");
    const deactivated = await givenPlannedStory(people, sprint.id, "Deactivated");
    await rules.assignWorkItem(people.master, deactivated.key, people.tester.id, clock.now());
    await rules.removeTeamMember(people.master, people.project.id, people.dev.id, clock.now());
    await rules.deactivatePerson(people.admin, people.tester.id, clock.now());

    const started = await rules.startSprint(people.master, sprint.id, clock.now());

    expect(started).toEqual({
      ok: false,
      refusal: "SprintItemsIncomplete",
      details: {
        incomplete: [
          { key: removed.key, title: "Removed", missing: ["assignee"] },
          { key: deactivated.key, title: "Deactivated", missing: ["assignee"] },
        ],
      },
    });
  });

  it("is refused to everyone but the Scrum Master", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    await givenPlannedStory(people, sprint.id, "A Story");
    const start = (actor: People["owner"]) => rules.startSprint(actor, sprint.id, clock.now());

    expect(await start(people.owner)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await start(people.dev)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await start(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.startSprint(people.master, 9999, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("is refused while another Sprint in the Project is active", async () => {
    const people = await givenProject();
    const first = await givenPlannedSprint(people);
    await givenPlannedStory(people, first.id, "First");
    const second = await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    await givenPlannedStory(people, second.id, "Second", timeline("2026-03-16", "2026-03-18"));

    await rules.startSprint(people.master, first.id, clock.now());
    const refused = await rules.startSprint(people.master, second.id, clock.now());

    expect(refused).toEqual({ ok: false, refusal: "AnotherSprintActive" });
    expect(await db.sprint.count({ where: { state: "active" } })).toBe(1);
  });

  it("lets only one of two people who start two Sprints at once succeed", async () => {
    const people = await givenProject();
    const first = await givenPlannedSprint(people);
    await givenPlannedStory(people, first.id, "First");
    const second = await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    await givenPlannedStory(people, second.id, "Second", timeline("2026-03-16", "2026-03-18"));

    const results = await Promise.all([
      rules.startSprint(people.master, first.id, clock.now()),
      rules.startSprint(people.master, second.id, clock.now()),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, refusal: "AnotherSprintActive" }]);
    expect(await db.sprint.count({ where: { state: "active" } })).toBe(1);
  });

  it("refuses a Sprint that is already active", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    await givenPlannedStory(people, sprint.id, "A Story");
    await rules.startSprint(people.master, sprint.id, clock.now());

    expect(await rules.startSprint(people.master, sprint.id, clock.now())).toEqual({ ok: false, refusal: "SprintNotPlanned" });
  });

  it("freezes the dates of an active Sprint", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    await givenPlannedStory(people, sprint.id, "A Story");
    await rules.startSprint(people.master, sprint.id, clock.now());

    const edited = await rules.editSprint(people.master, sprint.id, { name: "Sprint 1", goal: "Same", startDate: "2026-03-09" });

    expect(edited).toEqual({ ok: false, refusal: "SprintNotPlanned" });
  });

  it("still lets the Scrum Master assign work and set Timelines in the active Sprint", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenPlannedStory(people, sprint.id, "A Story");
    await rules.startSprint(people.master, sprint.id, clock.now());

    const reassigned = await rules.assignWorkItem(people.master, story.key, people.tester.id, clock.now());
    const moved = await rules.setTimeline(people.master, story.key, timeline("2026-03-03", "2026-03-08"), clock.now());

    expect(reassigned).toMatchObject({ ok: true, value: { assignee: { id: people.tester.id } } });
    expect(moved).toMatchObject({ ok: true, value: { timeline: timeline("2026-03-03", "2026-03-08") } });
  });
});

describe("planning around a start", () => {
  it("never lets an item join a Sprint that another request just started", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    await givenPlannedStory(people, sprint.id, "A Story");
    const extra = await givenReadyStory(people, "Late addition");

    const [started, added] = await Promise.all([
      rules.startSprint(people.master, sprint.id, clock.now()),
      rules.addToSprint(people.master, sprint.id, extra.key, { now: clock.now() }),
    ]);

    expect(started.ok && added.ok).toBe(false);
    if (started.ok) expect(added).toMatchObject({ ok: false, refusal: "AssignmentRequired" });
    else expect(started).toMatchObject({ refusal: "SprintItemsIncomplete", details: { incomplete: [{ key: extra.key }] } });
  });
});
