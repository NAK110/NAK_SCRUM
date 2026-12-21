import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenReadyBug, givenReadyStory, givenStoryInSprint, givenTask, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const timeline = (startDate: string, dueDate: string) => ({ startDate, dueDate });
const week = timeline("2026-03-09", "2026-03-13");

async function givenActiveSprint(people: People) {
  const sprint = await givenPlannedSprint(people);
  const planned = await givenStoryInSprint(people, sprint.id, "Planned before the start");
  await rules.assignWorkItem(people.master, planned.key, people.dev.id, clock.now());
  await rules.setTimeline(people.master, planned.key, timeline("2026-03-02", "2026-03-06"), clock.now());
  const started = await rules.startSprint(people.master, sprint.id, clock.now());
  if (!started.ok) throw new Error(`could not start the Sprint: ${started.refusal}`);
  return { sprint, planned };
}

async function scopeEventsOf(sprintId: number) {
  const events = await db.historyEvent.findMany({
    where: { sprintId, kind: { in: ["scope_added", "scope_removed"] } },
    orderBy: { id: "asc" },
    include: { workItem: true },
  });
  return events.map((event) => ({
    kind: event.kind,
    number: event.workItem.number,
    actorId: event.actorId,
    occurredAt: event.occurredAt,
    oldValue: event.oldValue,
    newValue: event.newValue,
  }));
}

describe("adding an item to an active Sprint", () => {
  it("takes a Ready item with its Assignee and Timeline in one action and records the Scope Change", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveSprint(people);
    const urgent = await givenReadyBug(people, "Payments fail", 8);
    clock.advanceDays(7);

    const added = await rules.addToSprint(people.master, sprint.id, urgent.key, {
      now: clock.now(),
      assigneeId: people.tester.id,
      timeline: week,
    });

    expect(added).toMatchObject({
      ok: true,
      value: {
        state: "active",
        totalStoryPoints: 13,
        items: [{ key: "NAK-1" }, { key: urgent.key, storyPoints: 8, assignee: { id: people.tester.id }, timeline: week }],
      },
    });
    expect(await scopeEventsOf(sprint.id)).toEqual([
      { kind: "scope_added", number: 2, actorId: people.master.id, occurredAt: clock.now(), oldValue: null, newValue: { sprintName: "Sprint 1", storyPoints: 8 } },
    ]);
    expect(await rules.showWorkItem(people.dev, urgent.key)).toMatchObject({
      ok: true,
      value: {
        sprint: { id: sprint.id },
        history: expect.arrayContaining([
          expect.objectContaining({ kind: "assignee_changed" }),
          expect.objectContaining({ kind: "timeline_changed" }),
          expect.objectContaining({ kind: "scope_added", actor: { id: people.master.id, name: "Sam Master" } }),
        ]),
      },
    });
  });

  it("is refused without an Assignee or a Timeline, and names what is missing", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveSprint(people);
    const urgent = await givenReadyBug(people);
    const add = (change: { assigneeId?: number; timeline?: ReturnType<typeof timeline> }) =>
      rules.addToSprint(people.master, sprint.id, urgent.key, { now: clock.now(), ...change });

    expect(await add({})).toEqual({
      ok: false,
      refusal: "AssignmentRequired",
      details: { incomplete: [{ key: urgent.key, title: "Sign in does nothing", missing: ["assignee", "timeline"] }] },
    });
    expect(await add({ assigneeId: people.dev.id })).toMatchObject({ refusal: "AssignmentRequired", details: { incomplete: [{ missing: ["timeline"] }] } });
    expect(await add({ timeline: week })).toMatchObject({ refusal: "AssignmentRequired", details: { incomplete: [{ missing: ["assignee"] }] } });
    expect(await rules.addToSprint(people.master, sprint.id, urgent.key, { now: clock.now() })).toMatchObject({ refusal: "AssignmentRequired" });
    expect(await scopeEventsOf(sprint.id)).toEqual([]);
    expect(await rules.showWorkItem(people.dev, urgent.key)).toMatchObject({ ok: true, value: { sprint: null, assignee: null } });
  });

  it("is refused for an item that is not Ready, and says why", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveSprint(people);
    const bare = await rules.createStory(people.owner, people.project.id, { title: "Idea", description: "", acceptanceCriteria: [] }, clock.now());
    if (!bare.ok) throw new Error("setup failed");

    const added = await rules.addToSprint(people.master, sprint.id, bare.value.key, { now: clock.now(), assigneeId: people.dev.id, timeline: week });

    expect(added).toEqual({ ok: false, refusal: "ItemNotReady", details: { missing: ["description", "acceptance_criteria", "story_points"] } });
  });

  it("is refused for an Assignee who is not an active Team Member of the Project", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveSprint(people);
    const urgent = await givenReadyBug(people);
    const add = (assigneeId: number) => rules.addToSprint(people.master, sprint.id, urgent.key, { now: clock.now(), assigneeId, timeline: week });
    await rules.deactivatePerson(people.admin, people.tester.id, clock.now());

    expect(await add(people.outsider.id)).toEqual({ ok: false, refusal: "AssigneeNotTeamMember" });
    expect(await add(people.owner.id)).toEqual({ ok: false, refusal: "AssigneeNotTeamMember" });
    expect(await add(people.tester.id)).toEqual({ ok: false, refusal: "AssigneeNotTeamMember" });
  });

  it("is refused for a Timeline that is out of order or outside the Sprint", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveSprint(people);
    const urgent = await givenReadyBug(people);
    const add = (dates: ReturnType<typeof timeline>) =>
      rules.addToSprint(people.master, sprint.id, urgent.key, { now: clock.now(), assigneeId: people.dev.id, timeline: dates });

    expect(await add(timeline("2026-03-13", "2026-03-09"))).toEqual({ ok: false, refusal: "TimelineOutOfOrder" });
    expect(await add(timeline("2026-03-01", "2026-03-05"))).toEqual({ ok: false, refusal: "TimelineOutsideSprint" });
    expect(await add(timeline("2026-03-10", "2026-03-16"))).toEqual({ ok: false, refusal: "TimelineOutsideSprint" });
    expect(await add(timeline("2026-03-02", "2026-03-15"))).toMatchObject({ ok: true });
  });

  it("is refused for an item that is already in a Sprint, a Task, an Epic, or an Archived item", async () => {
    const people = await givenProject();
    const { sprint, planned } = await givenActiveSprint(people);
    const next = await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    const inNext = await givenStoryInSprint(people, next.id, "Planned later");
    const task = await givenTask(people, planned.key);
    const epic = await rules.createEpic(people.owner, people.project.id, { title: "Epic", description: "" }, clock.now());
    if (!epic.ok) throw new Error("setup failed");
    const archived = await givenReadyStory(people, "Archived");
    await rules.archiveWorkItem(people.owner, archived.key, clock.now());
    const add = (key: string) => rules.addToSprint(people.master, sprint.id, key, { now: clock.now(), assigneeId: people.dev.id, timeline: week });

    expect(await add(planned.key)).toEqual({ ok: false, refusal: "ItemInSprint" });
    expect(await add(inNext.key)).toEqual({ ok: false, refusal: "ItemInSprint" });
    expect(await add(task.key)).toEqual({ ok: false, refusal: "OnlyStoriesAndBugsInSprints" });
    expect(await add(epic.value.key)).toEqual({ ok: false, refusal: "OnlyStoriesAndBugsInSprints" });
    expect(await add(archived.key)).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(await add("NAK-99")).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("is refused to everyone but the Scrum Master, and for a closed Sprint", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveSprint(people);
    const urgent = await givenReadyBug(people);
    const add = (actor: People["owner"]) => rules.addToSprint(actor, sprint.id, urgent.key, { now: clock.now(), assigneeId: people.dev.id, timeline: week });

    expect(await add(people.owner)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await add(people.dev)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await add(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });

    await db.sprint.update({ where: { id: sprint.id }, data: { state: "closed" } });
    expect(await add(people.master)).toEqual({ ok: false, refusal: "SprintClosed" });
  });

  it("keeps an item's earlier Assignee without a second Assignee event", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveSprint(people);
    const urgent = await givenReadyBug(people);
    await rules.assignWorkItem(people.master, urgent.key, people.dev.id, clock.now());

    await rules.addToSprint(people.master, sprint.id, urgent.key, { now: clock.now(), assigneeId: people.dev.id, timeline: week });

    const shown = await rules.showWorkItem(people.dev, urgent.key);
    expect(shown.ok && shown.value.history.filter((entry) => entry.kind === "assignee_changed")).toHaveLength(1);
  });
});

async function backlogKeys(people: People) {
  const backlog = await rules.showBacklog(people.dev, people.project.id, {});
  return backlog.ok ? backlog.value.items.map((item) => item.key) : [];
}

describe("removing an item from an active Sprint", () => {
  it("returns it to the top of the Backlog, clears its Timeline and its Tasks' Timelines, and records the Scope Change", async () => {
    const people = await givenProject();
    const { sprint, planned } = await givenActiveSprint(people);
    const task = await givenTask(people, planned.key);
    await rules.assignWorkItem(people.master, task.key, people.tester.id, clock.now());
    await rules.setTimeline(people.master, task.key, timeline("2026-03-03", "2026-03-04"), clock.now());
    const waiting = await givenReadyStory(people, "Waiting");
    clock.advanceDays(3);

    const removed = await rules.removeFromSprint(people.master, sprint.id, planned.key, clock.now());

    expect(removed).toMatchObject({ ok: true, value: { state: "active", totalStoryPoints: 0, items: [] } });
    expect(await backlogKeys(people)).toEqual([planned.key, waiting.key]);
    expect(await rules.showWorkItem(people.dev, planned.key)).toMatchObject({
      ok: true,
      value: { sprint: null, timeline: null, assignee: { id: people.dev.id }, tasks: [{ key: task.key, timeline: null }] },
    });
    expect(await scopeEventsOf(sprint.id)).toEqual([
      { kind: "scope_removed", number: 1, actorId: people.master.id, occurredAt: clock.now(), oldValue: { sprintName: "Sprint 1", storyPoints: 5 }, newValue: null },
    ]);
    const history = await rules.showWorkItem(people.dev, planned.key);
    expect(history.ok && history.value.history.map((entry) => entry.kind)).toEqual([
      "created",
      "story_points_changed",
      "assignee_changed",
      "timeline_changed",
      "timeline_changed",
      "scope_removed",
    ]);
  });

  it("keeps the Status of an item taken out, except an item in In Review, which goes back to In Progress", async () => {
    const people = await givenProject();
    const { sprint, planned } = await givenActiveSprint(people);
    const second = await givenReadyStory(people, "Second");
    await rules.addToSprint(people.master, sprint.id, second.key, { now: clock.now(), assigneeId: people.dev.id, timeline: week });
    await db.workItem.updateMany({ where: { number: 1 }, data: { status: "in_review" } });
    await db.workItem.updateMany({ where: { number: 2 }, data: { status: "in_progress" } });

    await rules.removeFromSprint(people.master, sprint.id, planned.key, clock.now());
    await rules.removeFromSprint(people.master, sprint.id, second.key, clock.now());

    expect(await rules.showWorkItem(people.dev, planned.key)).toMatchObject({ ok: true, value: { status: "in_progress", sprint: null } });
    expect(await rules.showWorkItem(people.dev, second.key)).toMatchObject({ ok: true, value: { status: "in_progress", sprint: null } });
    const history = await db.historyEvent.findMany({ where: { kind: "status_changed" }, include: { workItem: true } });
    expect(history.map((event) => [event.workItem.number, event.oldValue, event.newValue])).toEqual([
      [1, { status: "in_review", sprint: { id: sprint.id, name: "Sprint 1" } }, { status: "in_progress", sprint: { id: sprint.id, name: "Sprint 1" } }],
    ]);
  });

  it("removes the Blocked mark of an item taken out and records who removed it", async () => {
    const people = await givenProject();
    const { sprint, planned } = await givenActiveSprint(people);
    await rules.markBlocked(people.dev, planned.key, "Waiting for the API", clock.now());

    await rules.removeFromSprint(people.master, sprint.id, planned.key, clock.now());

    expect(await rules.showWorkItem(people.dev, planned.key)).toMatchObject({ ok: true, value: { blockedReason: null } });
    const events = await db.historyEvent.findMany({ where: { kind: "unblocked" } });
    expect(events.map((event) => [event.actorId, event.oldValue, event.newValue])).toEqual([
      [people.master.id, { reason: "Waiting for the API", sprint: { id: sprint.id, name: "Sprint 1" } }, null],
    ]);
  });

  it("refuses a Done item and changes nothing", async () => {
    const people = await givenProject();
    const { sprint, planned } = await givenActiveSprint(people);
    await db.workItem.update({ where: { id: (await db.workItem.findFirstOrThrow({ where: { number: 1 } })).id }, data: { status: "done" } });

    const removed = await rules.removeFromSprint(people.master, sprint.id, planned.key, clock.now());

    expect(removed).toEqual({ ok: false, refusal: "ItemDone" });
    expect(await scopeEventsOf(sprint.id)).toEqual([]);
    expect(await rules.showWorkItem(people.dev, planned.key)).toMatchObject({ ok: true, value: { sprint: { id: sprint.id } } });
  });

  it("is refused for an item outside the Sprint, everyone but the Scrum Master, and a closed Sprint", async () => {
    const people = await givenProject();
    const { sprint, planned } = await givenActiveSprint(people);
    const elsewhere = await givenReadyStory(people, "Not in the Sprint");

    expect(await rules.removeFromSprint(people.master, sprint.id, elsewhere.key, clock.now())).toEqual({ ok: false, refusal: "ItemNotInSprint" });
    expect(await rules.removeFromSprint(people.owner, sprint.id, planned.key, clock.now())).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.removeFromSprint(people.dev, sprint.id, planned.key, clock.now())).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.removeFromSprint(people.outsider, sprint.id, planned.key, clock.now())).toEqual({ ok: false, refusal: "NotProjectMember" });

    await db.sprint.update({ where: { id: sprint.id }, data: { state: "closed" } });
    expect(await rules.removeFromSprint(people.master, sprint.id, planned.key, clock.now())).toEqual({ ok: false, refusal: "SprintClosed" });
  });

  it("can take an item out and add it back, and each step is a separate Scope Change", async () => {
    const people = await givenProject();
    const { sprint, planned } = await givenActiveSprint(people);

    await rules.removeFromSprint(people.master, sprint.id, planned.key, clock.now());
    await rules.addToSprint(people.master, sprint.id, planned.key, { now: clock.now(), assigneeId: people.tester.id, timeline: week });

    expect((await scopeEventsOf(sprint.id)).map((event) => event.kind)).toEqual(["scope_removed", "scope_added"]);
    expect(await rules.showWorkItem(people.dev, planned.key)).toMatchObject({ ok: true, value: { assignee: { id: people.tester.id }, timeline: week } });
  });
});

describe("open items whose Assignee left", () => {
  async function givenStoryFor(people: People, sprintId: number, title: string, assignee: { id: number }) {
    const story = await givenStoryInSprint(people, sprintId, title);
    await rules.assignWorkItem(people.master, story.key, assignee.id, clock.now());
    await rules.setTimeline(people.master, story.key, timeline("2026-03-02", "2026-03-06"), clock.now());
    return story;
  }

  it("lists open items of a deactivated or removed person, and drops an item once it is reassigned", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const kept = await givenStoryFor(people, sprint.id, "Kept by Dev", people.dev);
    const byTester = await givenStoryFor(people, sprint.id, "Tester's Story", people.tester);
    const task = await givenTask(people, byTester.key);
    await rules.assignWorkItem(people.master, task.key, people.dev.id, clock.now());
    await rules.startSprint(people.master, sprint.id, clock.now());
    await rules.removeTeamMember(people.master, people.project.id, people.tester.id, clock.now());
    await rules.deactivatePerson(people.admin, people.dev.id, clock.now());

    const listed = await rules.listOrphanedWork(people.master, people.project.id);

    expect(listed).toEqual({
      ok: true,
      value: {
        items: [
          { key: kept.key, title: "Kept by Dev", type: "story", status: "to_do", assignee: { id: people.dev.id, name: "Dev Member" }, reason: "deactivated", sprint: { id: sprint.id, name: "Sprint 1" } },
          { key: byTester.key, title: "Tester's Story", type: "story", status: "to_do", assignee: { id: people.tester.id, name: "Tess Tester" }, reason: "removed", sprint: { id: sprint.id, name: "Sprint 1" } },
          { key: task.key, title: "Send the link", type: "task", status: "to_do", assignee: { id: people.dev.id, name: "Dev Member" }, reason: "deactivated", sprint: { id: sprint.id, name: "Sprint 1" } },
        ],
      },
    });

    const another = await rules.addTeamMember(people.master, people.project.id, people.outsider.id);
    if (!another.ok) throw new Error("setup failed");
    expect(await rules.assignWorkItem(people.master, kept.key, people.outsider.id, clock.now())).toMatchObject({ ok: true });
    const after = await rules.listOrphanedWork(people.master, people.project.id);
    expect(after.ok && after.value.items.map((item) => item.key)).toEqual([byTester.key, task.key]);
  });

  it("leaves out Done items, archived items, and items of people who are still active Team Members", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const finished = await givenStoryFor(people, sprint.id, "Finished", people.dev);
    await givenStoryFor(people, sprint.id, "Active person", people.tester);
    await rules.startSprint(people.master, sprint.id, clock.now());
    await db.workItem.updateMany({ where: { number: 1 }, data: { status: "done" } });
    await rules.deactivatePerson(people.admin, people.dev.id, clock.now());

    expect(finished.key).toBe("NAK-1");
    expect(await rules.listOrphanedWork(people.master, people.project.id)).toEqual({ ok: true, value: { items: [] } });
  });

  it("is for the Scrum Master only", async () => {
    const people = await givenProject();

    expect(await rules.listOrphanedWork(people.owner, people.project.id)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.listOrphanedWork(people.dev, people.project.id)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.listOrphanedWork(people.outsider, people.project.id)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.listOrphanedWork(people.master, 9999)).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("editing a Story during its Sprint", () => {
  it("lets the Product Owner change the description and acceptance criteria, and leaves a History Event for each", async () => {
    const people = await givenProject();
    const { planned } = await givenActiveSprint(people);
    const before = await rules.showWorkItem(people.dev, planned.key);
    if (!before.ok || before.value.type !== "story") throw new Error("setup failed");
    clock.advanceDays(2);

    const edited = await rules.editStory(
      people.owner,
      planned.key,
      { title: before.value.title, description: "Corrected description", acceptanceCriteria: ["A link arrives", "The link expires"], version: before.value.version },
      clock.now(),
    );

    expect(edited).toMatchObject({ ok: true, value: { description: "Corrected description", sprint: { name: "Sprint 1" } } });
    const events = edited.ok && edited.value.history.filter((entry) => entry.kind === "description_changed" || entry.kind === "acceptance_criteria_changed");
    expect(events).toEqual([
      expect.objectContaining({ kind: "description_changed", actor: { id: people.owner.id, name: "Olga Owner" }, occurredAt: clock.now().toISOString(), newValue: "Corrected description" }),
      expect.objectContaining({ kind: "acceptance_criteria_changed", newValue: ["A link arrives", "The link expires"] }),
    ]);
  });
});
