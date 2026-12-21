import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClock, db, resetDatabase, rules } from "./helpers";
import { givenProject, type People } from "./fixtures";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const sprintContent = { name: "Sprint 1", goal: "Let people recover accounts", startDate: "2026-03-02" };

async function givenSprint(people: People, overrides: Partial<typeof sprintContent> = {}) {
  const created = await rules.createSprint(people.master, people.project.id, { ...sprintContent, ...overrides });
  if (!created.ok) throw new Error(`could not create the Sprint: ${created.refusal}`);
  return created.value;
}

describe("creating a Sprint", () => {
  it("lets the Scrum Master create a planned Sprint whose end date comes from the Project's Sprint length", async () => {
    const people = await givenProject();

    const created = await rules.createSprint(people.master, people.project.id, sprintContent);

    expect(people.project.sprintLengthDays).toBe(14);
    expect(created).toMatchObject({
      ok: true,
      value: {
        projectId: people.project.id,
        name: "Sprint 1",
        goal: "Let people recover accounts",
        state: "planned",
        startDate: "2026-03-02",
        endDate: "2026-03-15",
        totalStoryPoints: 0,
        items: [],
      },
    });
  });

  it("uses the Sprint length of the Project, including across a month end", async () => {
    const admin = await givenProject();
    const short = await rules.createProject(admin.admin, {
      name: "Short",
      key: "SHT",
      sprintLengthDays: 7,
      productOwnerId: admin.owner.id,
      scrumMasterId: admin.master.id,
    });
    if (!short.ok) throw new Error("setup failed");

    const created = await rules.createSprint(admin.master, short.value.id, { ...sprintContent, startDate: "2026-02-26" });

    expect(created).toMatchObject({ ok: true, value: { startDate: "2026-02-26", endDate: "2026-03-04" } });
  });

  it("refuses everyone but the Scrum Master", async () => {
    const people = await givenProject();
    const create = (actor: People["owner"]) => rules.createSprint(actor, people.project.id, sprintContent);

    expect(await create(people.owner)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await create(people.dev)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await create(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await create(people.admin)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.createSprint(people.master, 9999, sprintContent)).toEqual({ ok: false, refusal: "NotFound" });
  });
});

const storyContent = { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] };

async function givenReadyStory(people: People, storyPoints: 1 | 2 | 3 | 5 | 8 | 13 = 5, title = storyContent.title) {
  const created = await rules.createStory(people.owner, people.project.id, { ...storyContent, title }, clock.now());
  if (!created.ok) throw new Error(`could not create the Story: ${created.refusal}`);
  const estimated = await rules.setStoryPoints(people.master, created.value.key, storyPoints, clock.now());
  if (!estimated.ok) throw new Error(`could not estimate the Story: ${estimated.refusal}`);
  return created.value;
}

async function givenReadyBug(people: People, storyPoints: 1 | 2 | 3 | 5 | 8 | 13 = 3) {
  const created = await rules.createBug(
    people.dev,
    people.project.id,
    { title: "Sign in does nothing", description: "", stepsToReproduce: "Click Sign in" },
    clock.now(),
  );
  if (!created.ok) throw new Error(`could not report the Bug: ${created.refusal}`);
  const estimated = await rules.setStoryPoints(people.master, created.value.key, storyPoints, clock.now());
  if (!estimated.ok) throw new Error(`could not estimate the Bug: ${estimated.refusal}`);
  return created.value;
}

const backlogKeys = async (people: People) => {
  const backlog = await rules.showBacklog(people.dev, people.project.id);
  return backlog.ok ? backlog.value.items.map((item) => item.key) : backlog.refusal;
};

describe("listing Sprints", () => {
  it("shows several planned Sprints at once, in start order, to every member and to an Administrator", async () => {
    const people = await givenProject();
    await givenSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    await givenSprint(people, { name: "Sprint 1", startDate: "2026-03-02" });
    await givenSprint(people, { name: "Parallel", startDate: "2026-03-02" });

    const asDev = await rules.listSprints(people.dev, people.project.id);
    const asAdmin = await rules.listSprints(people.admin, people.project.id);
    const asMaster = await rules.listSprints(people.master, people.project.id);

    expect(asDev).toMatchObject({
      ok: true,
      value: { canPlan: false, sprints: [{ name: "Sprint 1" }, { name: "Parallel" }, { name: "Sprint 2" }] },
    });
    expect(asDev.ok && asDev.value.sprints.every((sprint) => sprint.state === "planned")).toBe(true);
    expect(asAdmin).toMatchObject({ ok: true, value: { canPlan: false } });
    expect(asMaster).toMatchObject({ ok: true, value: { canPlan: true } });
    expect(await rules.listSprints(people.outsider, people.project.id)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.listSprints(people.dev, 9999)).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("moving Ready items into a planned Sprint", () => {
  it("takes a Ready Story and a Ready Bug out of the Backlog and totals their Story Points", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const story = await givenReadyStory(people, 5);
    const bug = await givenReadyBug(people, 3);
    const left = await givenReadyStory(people, 8, "Stays behind");

    const withStory = await rules.addToSprint(people.master, sprint.id, story.key, { now: clock.now() });
    const withBoth = await rules.addToSprint(people.master, sprint.id, bug.key, { now: clock.now() });

    expect(withStory).toMatchObject({ ok: true, value: { totalStoryPoints: 5, items: [{ key: story.key, type: "story" }] } });
    expect(withBoth).toMatchObject({
      ok: true,
      value: { totalStoryPoints: 8, items: [{ key: story.key, storyPoints: 5 }, { key: bug.key, type: "bug", storyPoints: 3 }] },
    });
    expect(await backlogKeys(people)).toEqual([left.key]);
    expect(await rules.showWorkItem(people.dev, story.key)).toMatchObject({ ok: true, value: { sprint: { id: sprint.id, name: "Sprint 1" } } });
    expect(await rules.showWorkItem(people.dev, left.key)).toMatchObject({ ok: true, value: { sprint: null } });
  });

  it("shows the planned Sprint's total in the list too", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    await rules.addToSprint(people.master, sprint.id, (await givenReadyStory(people, 13)).key, { now: clock.now() });

    const listed = await rules.listSprints(people.dev, people.project.id);

    expect(listed).toMatchObject({ ok: true, value: { sprints: [{ totalStoryPoints: 13 }] } });
  });

  it("refuses an item that isn't Ready and says what is missing", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const bare = await rules.createStory(people.owner, people.project.id, { title: "Bare", description: "", acceptanceCriteria: [] }, clock.now());
    const bug = await rules.createBug(people.dev, people.project.id, { title: "No steps", description: "", stepsToReproduce: "" }, clock.now());
    if (!bare.ok || !bug.ok) throw new Error("setup failed");

    expect(await rules.addToSprint(people.master, sprint.id, bare.value.key, { now: clock.now() })).toEqual({
      ok: false,
      refusal: "ItemNotReady",
      details: { missing: ["description", "acceptance_criteria", "story_points"] },
    });
    expect(await rules.addToSprint(people.master, sprint.id, bug.value.key, { now: clock.now() })).toEqual({
      ok: false,
      refusal: "ItemNotReady",
      details: { missing: ["steps_to_reproduce", "story_points"] },
    });
    expect(await backlogKeys(people)).toEqual([bare.value.key, bug.value.key]);
  });

  it("refuses everyone but the Scrum Master", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const story = await givenReadyStory(people);
    const add = (actor: People["owner"]) => rules.addToSprint(actor, sprint.id, story.key, { now: clock.now() });

    expect(await add(people.owner)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await add(people.dev)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await add(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await add(people.admin)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await backlogKeys(people)).toEqual([story.key]);
  });

  it("refuses an Epic, a Task, an archived item, a missing key, and an item of another Project", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const story = await givenReadyStory(people);
    const epic = await rules.createEpic(people.owner, people.project.id, { title: "E", description: "" }, clock.now());
    const task = await rules.createTask(people.master, story.key, { title: "T", description: "" }, clock.now());
    const archived = await givenReadyStory(people, 2, "Archived");
    await rules.archiveWorkItem(people.owner, archived.key, clock.now());
    const other = await rules.createProject(people.admin, { name: "Other", key: "OTH", productOwnerId: people.owner.id, scrumMasterId: people.master.id });
    if (!epic.ok || !task.ok || !other.ok) throw new Error("setup failed");
    const foreign = await rules.createBug(people.master, other.value.id, { title: "Elsewhere", description: "", stepsToReproduce: "x" }, clock.now());
    if (!foreign.ok) throw new Error("setup failed");
    await rules.setStoryPoints(people.master, foreign.value.key, 2, clock.now());
    const add = (key: string) => rules.addToSprint(people.master, sprint.id, key, { now: clock.now() });

    expect(await add(epic.value.key)).toEqual({ ok: false, refusal: "OnlyStoriesAndBugsInSprints" });
    expect(await add(task.value.key)).toEqual({ ok: false, refusal: "OnlyStoriesAndBugsInSprints" });
    expect(await add(archived.key)).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(await add("NAK-99")).toEqual({ ok: false, refusal: "NotFound" });
    expect(await add(foreign.value.key)).toEqual({ ok: false, refusal: "NotFound" });
    expect(await rules.addToSprint(people.master, 9999, story.key, { now: clock.now() })).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("moves an item from one planned Sprint to another, and ignores a repeat", async () => {
    const people = await givenProject();
    const first = await givenSprint(people);
    const second = await givenSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    const story = await givenReadyStory(people, 5);

    await rules.addToSprint(people.master, first.id, story.key, { now: clock.now() });
    await rules.addToSprint(people.master, first.id, story.key, { now: clock.now() });
    const moved = await rules.addToSprint(people.master, second.id, story.key, { now: clock.now() });
    const listed = await rules.listSprints(people.dev, people.project.id);

    expect(moved).toMatchObject({ ok: true, value: { id: second.id, totalStoryPoints: 5 } });
    expect(listed).toMatchObject({
      ok: true,
      value: { sprints: [{ id: first.id, totalStoryPoints: 0, items: [] }, { id: second.id, items: [{ key: story.key }] }] },
    });
  });
});

describe("moving an item out of a Sprint", () => {
  it("returns it to the top of the Backlog and lowers the Sprint's total", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const moved = await givenReadyStory(people, 5, "Moves");
    const first = await givenReadyStory(people, 2, "First");
    const second = await givenReadyBug(people, 1);
    await rules.addToSprint(people.master, sprint.id, moved.key, { now: clock.now() });
    expect(await backlogKeys(people)).toEqual([first.key, second.key]);

    const removed = await rules.removeFromSprint(people.master, sprint.id, moved.key, clock.now());

    expect(removed).toMatchObject({ ok: true, value: { totalStoryPoints: 0, items: [] } });
    expect(await backlogKeys(people)).toEqual([moved.key, first.key, second.key]);
    expect(await rules.showWorkItem(people.dev, moved.key)).toMatchObject({ ok: true, value: { sprint: null } });
  });

  it("keeps the Product Owner's order for the rest of the Backlog and lets the Product Owner rank it again", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const a = await givenReadyStory(people, 1, "A");
    const b = await givenReadyStory(people, 1, "B");
    const c = await givenReadyStory(people, 1, "C");
    await rules.rankBacklogItem(people.owner, c.key, null);
    await rules.addToSprint(people.master, sprint.id, b.key, { now: clock.now() });

    await rules.removeFromSprint(people.master, sprint.id, b.key, clock.now());
    const ranked = await rules.rankBacklogItem(people.owner, a.key, null);

    expect(ranked).toEqual({ ok: true, value: {} });
    expect(await backlogKeys(people)).toEqual([a.key, b.key, c.key]);
  });

  it("refuses an item that isn't in that Sprint, and everyone but the Scrum Master", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const other = await givenSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    const story = await givenReadyStory(people);
    await rules.addToSprint(people.master, other.id, story.key, { now: clock.now() });

    expect(await rules.removeFromSprint(people.master, sprint.id, story.key, clock.now())).toEqual({ ok: false, refusal: "ItemNotInSprint" });
    expect(await rules.removeFromSprint(people.owner, other.id, story.key, clock.now())).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.removeFromSprint(people.dev, other.id, story.key, clock.now())).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.removeFromSprint(people.outsider, other.id, story.key, clock.now())).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.removeFromSprint(people.master, other.id, "NAK-99", clock.now())).toEqual({ ok: false, refusal: "NotFound" });
    expect(await rules.listSprints(people.dev, people.project.id)).toMatchObject({ ok: true, value: { sprints: [{ items: [] }, { items: [{ key: story.key }] }] } });
  });
});

describe("Tasks and the Sprint of their Story", () => {
  it("puts a Story's Tasks in its Sprint, whenever they were created, and moves them with it", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const story = await givenReadyStory(people);
    const early = await rules.createTask(people.master, story.key, { title: "Early", description: "" }, clock.now());
    if (!early.ok) throw new Error("setup failed");

    const planned = await rules.addToSprint(people.master, sprint.id, story.key, { now: clock.now() });
    const late = await rules.createTask(people.dev, story.key, { title: "Late", description: "" }, clock.now());
    if (!late.ok) throw new Error("setup failed");

    expect(planned).toMatchObject({ ok: true, value: { items: [{ key: story.key, tasks: [{ key: early.value.key }] }] } });
    expect(late.value).toMatchObject({ sprint: { id: sprint.id, name: "Sprint 1" } });
    expect(await rules.showWorkItem(people.dev, early.value.key)).toMatchObject({ ok: true, value: { sprint: { id: sprint.id } } });
    expect(await rules.listSprints(people.dev, people.project.id)).toMatchObject({
      ok: true,
      value: { sprints: [{ items: [{ tasks: [{ key: early.value.key }, { key: late.value.key }] }] }] },
    });

    await rules.removeFromSprint(people.master, sprint.id, story.key, clock.now());
    expect(await rules.showWorkItem(people.dev, early.value.key)).toMatchObject({ ok: true, value: { sprint: null } });
    expect(await rules.showWorkItem(people.dev, late.value.key)).toMatchObject({ ok: true, value: { sprint: null } });
  });

  it("lists no Task of its own in the Backlog or as a Sprint item", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const story = await givenReadyStory(people);
    await rules.createTask(people.master, story.key, { title: "T", description: "" }, clock.now());

    const planned = await rules.addToSprint(people.master, sprint.id, story.key, { now: clock.now() });

    expect(planned.ok && planned.value.items.map((item) => item.key)).toEqual([story.key]);
  });
});

describe("editing a planned Sprint", () => {
  it("lets the Scrum Master change the name, goal, and start date, and recalculates the end date", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);

    const edited = await rules.editSprint(people.master, sprint.id, { name: "Renamed", goal: "A new goal", startDate: "2026-03-09" });

    expect(edited).toMatchObject({
      ok: true,
      value: { id: sprint.id, name: "Renamed", goal: "A new goal", startDate: "2026-03-09", endDate: "2026-03-22", state: "planned" },
    });
  });

  it("refuses everyone but the Scrum Master, and a Sprint that does not exist", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const content = { name: "Renamed", goal: "Goal", startDate: "2026-03-09" };

    expect(await rules.editSprint(people.owner, sprint.id, content)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.editSprint(people.dev, sprint.id, content)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.editSprint(people.outsider, sprint.id, content)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.editSprint(people.master, 9999, content)).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("a Sprint that is not planned", () => {
  it("can't be edited, takes no item without an Assignee and Timeline, and lets no item move to another Sprint", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const story = await givenReadyStory(people);
    const inside = await givenReadyStory(people, 2, "Inside");
    await rules.addToSprint(people.master, sprint.id, inside.key, { now: clock.now() });
    const other = await givenSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    await db.sprint.update({ where: { id: sprint.id }, data: { state: "active" } });

    expect(await rules.editSprint(people.master, sprint.id, sprintContent)).toEqual({ ok: false, refusal: "SprintNotPlanned" });
    expect(await rules.addToSprint(people.master, sprint.id, story.key, { now: clock.now() })).toMatchObject({ ok: false, refusal: "AssignmentRequired" });
    expect(await rules.addToSprint(people.master, other.id, inside.key, { now: clock.now() })).toEqual({ ok: false, refusal: "SprintNotPlanned" });
  });
});

describe("the archive and the Sprint", () => {
  it("refuses to archive an item in a Sprint, and a Task whose Story is in one, until they are out", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const story = await givenReadyStory(people);
    const bug = await givenReadyBug(people);
    const task = await rules.createTask(people.master, story.key, { title: "T", description: "" }, clock.now());
    if (!task.ok) throw new Error("setup failed");
    await rules.addToSprint(people.master, sprint.id, story.key, { now: clock.now() });
    await rules.addToSprint(people.master, sprint.id, bug.key, { now: clock.now() });

    expect(await rules.archiveWorkItem(people.owner, story.key, clock.now())).toEqual({ ok: false, refusal: "ItemInSprint" });
    expect(await rules.archiveWorkItem(people.owner, bug.key, clock.now())).toEqual({ ok: false, refusal: "ItemInSprint" });
    expect(await rules.archiveWorkItem(people.master, task.value.key, clock.now())).toEqual({ ok: false, refusal: "ItemInSprint" });

    await rules.removeFromSprint(people.master, sprint.id, story.key, clock.now());
    expect(await rules.archiveWorkItem(people.master, task.value.key, clock.now())).toMatchObject({ ok: true, value: { archived: true } });
    expect(await rules.archiveWorkItem(people.owner, story.key, clock.now())).toMatchObject({ ok: true, value: { archived: true } });
  });

  it("refuses to rank an item that is in a Sprint", async () => {
    const people = await givenProject();
    const sprint = await givenSprint(people);
    const story = await givenReadyStory(people);
    const other = await givenReadyStory(people, 2, "Other");
    await rules.addToSprint(people.master, sprint.id, story.key, { now: clock.now() });

    expect(await rules.rankBacklogItem(people.owner, story.key, null)).toEqual({ ok: false, refusal: "ItemInSprint" });
    expect(await rules.rankBacklogItem(people.owner, other.key, story.key)).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("the database's Sprint rules", () => {
  it("refuse two active Sprints in one Project, a Sprint that ends before it starts, and a Sprint on an Epic", async () => {
    const people = await givenProject();
    const first = await givenSprint(people);
    const second = await givenSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    const epic = await rules.createEpic(people.owner, people.project.id, { title: "E", description: "" }, clock.now());
    if (!epic.ok) throw new Error("setup failed");

    await db.sprint.update({ where: { id: first.id }, data: { state: "active" } });
    await expect(db.sprint.update({ where: { id: second.id }, data: { state: "active" } })).rejects.toThrow();
    await expect(db.sprint.update({ where: { id: second.id }, data: { endDate: new Date("2026-03-01T00:00:00Z") } })).rejects.toThrow();
    await expect(
      db.workItem.update({ where: { projectId_number: { projectId: people.project.id, number: 1 } }, data: { sprintId: first.id } }),
    ).rejects.toThrow();
  });
});
