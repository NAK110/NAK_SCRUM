import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenStoryInSprint, givenTask, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function plan(people: People, key: string, assignee: { id: number }, dueDate: string) {
  const assigned = await rules.assignWorkItem(people.master, key, assignee.id, clock.now());
  if (!assigned.ok) throw new Error(`could not assign ${key}: ${assigned.refusal}`);
  const set = await rules.setTimeline(people.master, key, { startDate: "2026-03-02", dueDate }, clock.now());
  if (!set.ok) throw new Error(`could not set the Timeline of ${key}: ${set.refusal}`);
}

async function startSprint(people: People, sprintId: number) {
  const started = await rules.startSprint(people.master, sprintId, clock.now());
  if (!started.ok) throw new Error(`could not start the Sprint: ${started.refusal}`);
}

async function givenSecondProject(people: People) {
  const created = await rules.createProject(people.admin, {
    name: "Other",
    key: "OTH",
    productOwnerId: people.owner.id,
    scrumMasterId: people.master.id,
  });
  if (!created.ok) throw new Error(created.refusal);
  await rules.addTeamMember(people.master, created.value.id, people.dev.id);
  const story = await rules.createStory(
    people.owner,
    created.value.id,
    { title: "Export the report", description: "As a user...", acceptanceCriteria: ["A file downloads"] },
    clock.now(),
  );
  if (!story.ok) throw new Error(story.refusal);
  await rules.setStoryPoints(people.master, story.value.key, 3, clock.now());
  const sprint = await rules.createSprint(people.master, created.value.id, { name: "Other sprint", goal: "Reports", startDate: "2026-03-02" });
  if (!sprint.ok) throw new Error(sprint.refusal);
  await rules.addToSprint(people.master, sprint.value.id, story.value.key, { now: clock.now() });
  await plan(people, story.value.key, people.dev, "2026-03-04");
  await startSprint(people, sprint.value.id);
  return { project: created.value, story: story.value };
}

const myWork = async (actor: People["dev"], now = clock.now()) => {
  const shown = await rules.showMyWork(actor, now);
  if (!shown.ok) throw new Error(shown.refusal);
  return shown.value.items;
};

describe("My Work", () => {
  it("lists the person's open items from active Sprints in all their Projects, ordered by due date", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const later = await givenStoryInSprint(people, sprint.id, "Reset my password");
    const sooner = await givenStoryInSprint(people, sprint.id, "Change my email");
    await plan(people, later.key, people.dev, "2026-03-10");
    await plan(people, sooner.key, people.dev, "2026-03-05");
    await startSprint(people, sprint.id);
    const other = await givenSecondProject(people);

    expect(await myWork(people.dev)).toEqual([
      {
        key: other.story.key,
        title: "Export the report",
        type: "story",
        status: "to_do",
        project: { id: other.project.id, key: "OTH", name: "Other" },
        sprint: { id: expect.any(Number), name: "Other sprint" },
        storyKey: null,
        dueDate: "2026-03-04",
        overdue: false,
        blockedReason: null,
      },
      expect.objectContaining({ key: sooner.key, dueDate: "2026-03-05", project: expect.objectContaining({ key: "NAK" }) }),
      expect.objectContaining({ key: later.key, dueDate: "2026-03-10" }),
    ]);
  });

  it("includes a Task through its Story's Sprint, and puts an item with no due date last", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenStoryInSprint(people, sprint.id);
    await plan(people, story.key, people.dev, "2026-03-10");
    const task = await givenTask(people, story.key, "Send the link");
    await rules.assignWorkItem(people.master, task.key, people.tester.id, clock.now());
    await startSprint(people, sprint.id);

    expect(await myWork(people.tester)).toEqual([
      expect.objectContaining({ key: task.key, type: "task", storyKey: story.key, dueDate: null, sprint: expect.objectContaining({ name: "Sprint 1" }) }),
    ]);
  });

  it("leaves out Done and Archived items, items in a planned Sprint or the Backlog, and other people's items", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const open = await givenStoryInSprint(people, sprint.id, "Open");
    const finished = await givenStoryInSprint(people, sprint.id, "Finished");
    const dropped = await givenStoryInSprint(people, sprint.id, "Dropped");
    const theirs = await givenStoryInSprint(people, sprint.id, "Theirs");
    for (const story of [open, finished, dropped]) await plan(people, story.key, people.dev, "2026-03-10");
    await plan(people, theirs.key, people.tester, "2026-03-10");
    const doneTask = await givenTask(people, open.key, "Small piece");
    await rules.assignWorkItem(people.master, doneTask.key, people.dev.id, clock.now());
    await startSprint(people, sprint.id);
    await rules.moveWorkItem(people.dev, doneTask.key, "done", clock.now());
    await db.workItem.updateMany({ where: { id: (await db.workItem.findFirstOrThrow({ where: { number: Number(finished.key.split("-")[1]) } })).id }, data: { status: "done" } });
    await db.workItem.updateMany({ where: { number: Number(dropped.key.split("-")[1]) }, data: { archivedAt: clock.now() } });
    const planned = await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    const notYet = await givenStoryInSprint(people, planned.id, "Not yet");
    await rules.assignWorkItem(people.master, notYet.key, people.dev.id, clock.now());

    expect((await myWork(people.dev)).map((item) => item.key)).toEqual([open.key]);
  });

  it("leaves out a Project the person has left", async () => {
    const people = await givenProject();
    await givenSecondProject(people);
    await rules.removeTeamMember(people.master, people.project.id, people.dev.id, clock.now());

    expect((await myWork(people.dev)).map((item) => item.project.key)).toEqual(["OTH"]);
  });

  it("marks an item overdue only after its due date has passed in Phnom Penh", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenStoryInSprint(people, sprint.id);
    await plan(people, story.key, people.dev, "2026-03-06");
    await startSprint(people, sprint.id);

    const overdueAt = async (iso: string) => (await myWork(people.dev, new Date(iso)))[0]!.overdue;

    expect(await overdueAt("2026-03-06T16:59:00.000Z")).toBe(false);
    expect(await overdueAt("2026-03-06T17:00:00.000Z")).toBe(true);
    expect(await overdueAt("2026-03-02T01:00:00.000Z")).toBe(false);
  });

  it("shows the Blocked reason, and the item stays in its place in the list", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenStoryInSprint(people, sprint.id);
    await plan(people, story.key, people.dev, "2026-03-06");
    await startSprint(people, sprint.id);
    await rules.markBlocked(people.dev, story.key, "Waiting for the staging server", clock.now());

    expect(await myWork(people.dev)).toEqual([
      expect.objectContaining({ key: story.key, status: "to_do", blockedReason: "Waiting for the staging server" }),
    ]);
  });

  it("is empty for a person with no assigned work", async () => {
    const people = await givenProject();

    expect(await myWork(people.tester)).toEqual([]);
  });
});
