import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenReadyBug, givenReadyStory, givenStoryInSprint, givenTask, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const timeline = { startDate: "2026-03-02", dueDate: "2026-03-06" };

async function given<T>(step: string, result: Promise<{ ok: true; value: T } | { ok: false; refusal: string }>): Promise<T> {
  const settled = await result;
  if (!settled.ok) throw new Error(`could not ${step}: ${settled.refusal}`);
  return settled.value;
}

async function assign(people: People, key: string, assignee: { id: number }, dates = timeline) {
  await given("assign", rules.assignWorkItem(people.master, key, assignee.id, clock.now()));
  await given("set the Timeline", rules.setTimeline(people.master, key, dates, clock.now()));
}

const move = (people: People, key: string, status: "in_progress" | "in_review" | "done") =>
  given(`move ${key}`, rules.moveWorkItem(people.dev, key, status, clock.now()));

// * Sprint 1 holds a Story accepted by the Product Owner, a Story in review, a Story with one finished and one open Task, and a Story not started. Sprint 2 is planned and empty.
async function givenSprintReadyToClose(people: People) {
  const sprint = await givenPlannedSprint(people);
  const accepted = await givenStoryInSprint(people, sprint.id, "Accepted story");
  const inReview = await givenStoryInSprint(people, sprint.id, "Story in review");
  const working = await givenStoryInSprint(people, sprint.id, "Story with Tasks");
  const waiting = await givenStoryInSprint(people, sprint.id, "Story not started");
  const finishedTask = await givenTask(people, working.key, "Finished Task");
  const openTask = await givenTask(people, working.key, "Open Task");
  for (const item of [accepted, inReview, working, waiting]) await assign(people, item.key, people.dev);
  await assign(people, finishedTask.key, people.tester);
  await assign(people, openTask.key, people.tester);
  await given("start the Sprint", rules.startSprint(people.master, sprint.id, clock.now()));

  await move(people, accepted.key, "in_progress");
  await move(people, accepted.key, "in_review");
  await given("accept", rules.acceptWorkItem(people.owner, accepted.key, clock.now()));
  await move(people, inReview.key, "in_progress");
  await move(people, inReview.key, "in_review");
  await move(people, working.key, "in_progress");
  await given("finish the Task", rules.moveWorkItem(people.tester, finishedTask.key, "done", clock.now()));

  const next = await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
  return { sprint, next, accepted, inReview, working, waiting, finishedTask, openTask };
}

const toNext = (key: string, sprintId: number) => ({ key, sprintId });
const toBacklog = (key: string) => ({ key, sprintId: null });

async function backlogKeys(people: People) {
  const backlog = await rules.showBacklog(people.owner, people.project.id);
  return backlog.ok ? backlog.value.items.map((item) => item.key) : [];
}

async function historyKinds(people: People, key: string) {
  const shown = await rules.showWorkItem(people.dev, key);
  return shown.ok ? shown.value.history.map((entry) => entry.kind) : [];
}

describe("closing a Sprint", () => {
  it("sends each unfinished item to the next Sprint or to the top of the Backlog, in one action", async () => {
    const people = await givenProject();
    const { sprint, next, accepted, inReview, working, waiting } = await givenSprintReadyToClose(people);
    const idea = await givenReadyStory(people, "Already in the Backlog");

    const closed = await rules.closeSprint(
      people.master,
      sprint.id,
      [toNext(inReview.key, next.id), toBacklog(working.key), toBacklog(waiting.key)],
      clock.now(),
    );

    expect(closed).toMatchObject({ ok: true, value: { id: sprint.id, state: "closed" } });
    expect(await backlogKeys(people)).toEqual([working.key, waiting.key, idea.key]);
    const sprints = await rules.listSprints(people.owner, people.project.id);
    expect(sprints).toMatchObject({
      ok: true,
      value: {
        sprints: [
          { id: sprint.id, state: "closed", items: [{ key: accepted.key }] },
          { id: next.id, state: "planned", items: [{ key: inReview.key }] },
        ],
      },
    });
  });

  it("keeps Assignee, Story Points, and finished Tasks, and clears the Timelines of the item and its Tasks", async () => {
    const people = await givenProject();
    const { sprint, working, finishedTask, openTask } = await givenSprintReadyToClose(people);
    clock.advanceDays(14);

    await given("close", rules.closeSprint(people.master, sprint.id, [toBacklog(working.key), toBacklog("NAK-2"), toBacklog("NAK-4")], clock.now()));

    expect(await rules.showWorkItem(people.dev, working.key)).toMatchObject({
      ok: true,
      value: {
        sprint: null,
        status: "in_progress",
        storyPoints: 5,
        assignee: { id: people.dev.id },
        timeline: null,
        tasks: [
          { key: finishedTask.key, status: "done", assignee: { id: people.tester.id }, timeline: null },
          { key: openTask.key, status: "to_do", assignee: { id: people.tester.id }, timeline: null },
        ],
      },
    });
  });

  it("keeps the Status of an unfinished item, except an item in In Review, which goes back to In Progress", async () => {
    const people = await givenProject();
    const { sprint, inReview, working, waiting } = await givenSprintReadyToClose(people);

    await given("close", rules.closeSprint(people.master, sprint.id, [toBacklog(inReview.key), toBacklog(working.key), toBacklog(waiting.key)], clock.now()));

    const statuses = await Promise.all([inReview, working, waiting].map(async (item) => {
      const shown = await rules.showWorkItem(people.dev, item.key);
      return shown.ok && "status" in shown.value ? shown.value.status : null;
    }));
    expect(statuses).toEqual(["in_progress", "in_progress", "to_do"]);
    const history = await rules.showWorkItem(people.dev, inReview.key);
    expect(history.ok && history.value.history.filter((entry) => entry.kind === "status_changed").at(-1)).toMatchObject({
      actor: { id: people.master.id },
      oldValue: { status: "in_review", sprint: { id: sprint.id, name: "Sprint 1" } },
      newValue: { status: "in_progress", sprint: { id: sprint.id, name: "Sprint 1" } },
    });
  });

  it("removes the Blocked mark of a carried-over item and records who removed it", async () => {
    const people = await givenProject();
    const { sprint, next, working, waiting } = await givenSprintReadyToClose(people);
    await given("block", rules.markBlocked(people.dev, working.key, "Waiting for the API", clock.now()));
    await given("block", rules.markBlocked(people.dev, waiting.key, "No access", clock.now()));

    await given("close", rules.closeSprint(people.master, sprint.id, [toNext(working.key, next.id), toBacklog(waiting.key), toBacklog("NAK-2")], clock.now()));

    for (const item of [working, waiting]) {
      expect(await rules.showWorkItem(people.dev, item.key)).toMatchObject({ ok: true, value: { blockedReason: null } });
    }
    const events = await db.historyEvent.findMany({ where: { kind: "unblocked" }, orderBy: { id: "asc" }, include: { workItem: true } });
    expect(events.map((event) => [event.workItem.number, event.actorId, event.oldValue, event.newValue])).toEqual([
      [3, people.master.id, { reason: "Waiting for the API", sprint: { id: sprint.id, name: "Sprint 1" } }, null],
      [4, people.master.id, { reason: "No access", sprint: { id: sprint.id, name: "Sprint 1" } }, null],
    ]);
  });

  it("records each carry-over as a History Event of its own, and no Scope Change", async () => {
    const people = await givenProject();
    const { sprint, next, working, waiting } = await givenSprintReadyToClose(people);

    await given("close", rules.closeSprint(people.master, sprint.id, [toNext(working.key, next.id), toBacklog(waiting.key), toBacklog("NAK-2")], clock.now()));

    const carried = await db.historyEvent.findMany({ where: { kind: "carried_over" }, orderBy: { id: "asc" }, include: { workItem: true } });
    expect(carried.map((event) => [event.workItem.number, event.actorId, event.sprintId, event.oldValue, event.newValue])).toEqual([
      [2, people.master.id, sprint.id, { sprint: { id: sprint.id, name: "Sprint 1" } }, { sprint: null }],
      [3, people.master.id, sprint.id, { sprint: { id: sprint.id, name: "Sprint 1" } }, { sprint: { id: next.id, name: "Sprint 2" } }],
      [4, people.master.id, sprint.id, { sprint: { id: sprint.id, name: "Sprint 1" } }, { sprint: null }],
    ]);
    expect(await db.historyEvent.count({ where: { kind: { in: ["scope_added", "scope_removed"] }, sprintId: sprint.id } })).toBe(0);
    expect(await historyKinds(people, waiting.key)).toContain("timeline_changed");
  });

  it("shows the closed Sprint with its goal, its finished and unfinished items as they were, and the accepted Story Points", async () => {
    const people = await givenProject();
    const { sprint, next, accepted, inReview, working, waiting } = await givenSprintReadyToClose(people);
    clock.advanceDays(14);
    await given("close", rules.closeSprint(people.master, sprint.id, [toNext(inReview.key, next.id), toBacklog(working.key), toBacklog(waiting.key)], clock.now()));

    const shown = await rules.listSprints(people.tester, people.project.id);

    const closedSprint = shown.ok ? shown.value.sprints.find((candidate) => candidate.id === sprint.id) : undefined;
    expect(closedSprint).toMatchObject({
      goal: "Let people recover accounts",
      state: "closed",
      closing: {
        closedAt: clock.now().toISOString(),
        acceptedStoryPoints: 5,
        finished: [
          { key: accepted.key, title: "Accepted story", type: "story", statusAtClose: "done", storyPoints: 5, assignee: { id: people.dev.id }, destination: "none", destinationSprint: null },
        ],
        unfinished: [
          { key: inReview.key, statusAtClose: "in_review", destination: "sprint", destinationSprint: { id: next.id, name: "Sprint 2" } },
          { key: working.key, statusAtClose: "in_progress", destination: "backlog", destinationSprint: null },
          { key: waiting.key, statusAtClose: "to_do", destination: "backlog", destinationSprint: null },
        ],
      },
    });
    expect(shown.ok && shown.value.sprints.find((candidate) => candidate.id === next.id)).toMatchObject({ closing: null });
  });

  it("keeps the closed Sprint as it was after a carried item is finished in the next Sprint", async () => {
    const people = await givenProject();
    const { sprint, next, inReview } = await givenSprintReadyToClose(people);
    await given("close", rules.closeSprint(people.master, sprint.id, [toNext(inReview.key, next.id), toBacklog("NAK-3"), toBacklog("NAK-4")], clock.now()));
    await given("plan", rules.addToSprint(people.master, next.id, "NAK-3", { now: clock.now() }));
    await given("plan", rules.addToSprint(people.master, next.id, "NAK-4", { now: clock.now() }));
    for (const key of [inReview.key, "NAK-3", "NAK-4"]) await assign(people, key, people.dev, { startDate: "2026-03-16", dueDate: "2026-03-20" });
    await given("start the next Sprint", rules.startSprint(people.master, next.id, clock.now()));
    await move(people, inReview.key, "in_review");
    await given("accept", rules.acceptWorkItem(people.owner, inReview.key, clock.now()));

    const shown = await rules.listSprints(people.owner, people.project.id);

    expect(shown.ok && shown.value.sprints.find((candidate) => candidate.id === sprint.id)).toMatchObject({
      closing: { acceptedStoryPoints: 5, unfinished: expect.arrayContaining([expect.objectContaining({ key: inReview.key, statusAtClose: "in_review" })]) },
    });
    expect(shown.ok && shown.value.sprints.find((candidate) => candidate.id === next.id)).toMatchObject({ state: "active", totalStoryPoints: 15 });
  });

  it("lets the next Sprint start after the current one is closed", async () => {
    const people = await givenProject();
    const { sprint, next, working } = await givenSprintReadyToClose(people);
    expect(await rules.startSprint(people.master, next.id, clock.now())).toMatchObject({ ok: false, refusal: "AnotherSprintActive" });
    await given("close", rules.closeSprint(people.master, sprint.id, [toNext(working.key, next.id), toBacklog("NAK-2"), toBacklog("NAK-4")], clock.now()));

    expect(await rules.startSprint(people.master, next.id, clock.now())).toMatchObject({
      ok: false,
      refusal: "SprintItemsIncomplete",
      details: { incomplete: [{ key: working.key, missing: ["timeline"] }] },
    });
    await assign(people, working.key, people.dev, { startDate: "2026-03-16", dueDate: "2026-03-20" });
    expect(await rules.startSprint(people.master, next.id, clock.now())).toMatchObject({ ok: true, value: { state: "active" } });
  });

  it("closes a Sprint with no unfinished item without any destination", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenStoryInSprint(people, sprint.id);
    await assign(people, story.key, people.dev);
    await given("start", rules.startSprint(people.master, sprint.id, clock.now()));
    await move(people, story.key, "in_progress");
    await move(people, story.key, "in_review");
    await given("accept", rules.acceptWorkItem(people.owner, story.key, clock.now()));

    expect(await rules.closeSprint(people.master, sprint.id, [], clock.now())).toMatchObject({
      ok: true,
      value: { state: "closed", closing: { acceptedStoryPoints: 5, unfinished: [] } },
    });
  });

  it("closes a Bug that is unfinished like a Story", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const bug = await givenReadyBug(people);
    await given("plan", rules.addToSprint(people.master, sprint.id, bug.key, { now: clock.now() }));
    await assign(people, bug.key, people.tester);
    await given("start", rules.startSprint(people.master, sprint.id, clock.now()));

    const closed = await rules.closeSprint(people.master, sprint.id, [toBacklog(bug.key)], clock.now());

    expect(closed).toMatchObject({ ok: true, value: { closing: { unfinished: [{ key: bug.key, type: "bug", storyPoints: 3 }] } } });
    expect(await backlogKeys(people)).toEqual([bug.key]);
  });
});

describe("refusing to close a Sprint", () => {
  it("is refused until every unfinished item has a destination, names the ones without, and changes nothing", async () => {
    const people = await givenProject();
    const { sprint, working, waiting, inReview } = await givenSprintReadyToClose(people);

    const closed = await rules.closeSprint(people.master, sprint.id, [toBacklog(working.key)], clock.now());

    expect(closed).toEqual({
      ok: false,
      refusal: "DestinationsMissing",
      details: { unplaced: [{ key: inReview.key, title: "Story in review" }, { key: waiting.key, title: "Story not started" }] },
    });
    expect(await db.historyEvent.count({ where: { kind: "carried_over" } })).toBe(0);
    expect(await rules.showWorkItem(people.dev, working.key)).toMatchObject({ ok: true, value: { sprint: { id: sprint.id }, timeline } });
    expect(await rules.showWorkItem(people.dev, inReview.key)).toMatchObject({ ok: true, value: { status: "in_review" } });
    expect(await rules.listSprints(people.owner, people.project.id)).toMatchObject({ ok: true, value: { sprints: [{ state: "active", closing: null }, { state: "planned" }] } });
    expect(await db.sprintResult.count()).toBe(0);
  });

  it("is refused for a destination that is not a planned Sprint of this Project, and changes nothing", async () => {
    const people = await givenProject();
    const { sprint, next, working, waiting, inReview } = await givenSprintReadyToClose(people);
    const rest = [toBacklog(waiting.key), toBacklog(inReview.key)];
    const elsewhere = await rules.createProject(people.admin, { name: "Other", key: "OTH", productOwnerId: people.owner.id, scrumMasterId: people.master.id });
    if (!elsewhere.ok) throw new Error("setup failed");
    const foreign = await given("create", rules.createSprint(people.master, elsewhere.value.id, { name: "Foreign", goal: "x", startDate: "2026-03-16" }));
    const refused = { ok: false, refusal: "DestinationNotPlanned" };

    expect(await rules.closeSprint(people.master, sprint.id, [toNext(working.key, sprint.id), ...rest], clock.now())).toEqual(refused);
    expect(await rules.closeSprint(people.master, sprint.id, [toNext(working.key, foreign.id), ...rest], clock.now())).toEqual(refused);
    expect(await rules.closeSprint(people.master, sprint.id, [toNext(working.key, 999999), ...rest], clock.now())).toEqual(refused);
    await db.sprint.update({ where: { id: next.id }, data: { state: "closed" } });
    expect(await rules.closeSprint(people.master, sprint.id, [toNext(working.key, next.id), ...rest], clock.now())).toEqual(refused);
    expect(await rules.showWorkItem(people.dev, working.key)).toMatchObject({ ok: true, value: { sprint: { id: sprint.id } } });
  });

  it("is refused for a destination of an item that is Done or not in the Sprint", async () => {
    const people = await givenProject();
    const { sprint, working, waiting, inReview, accepted } = await givenSprintReadyToClose(people);
    const rest = [toBacklog(working.key), toBacklog(waiting.key), toBacklog(inReview.key)];
    const outside = await givenReadyStory(people, "Outside");

    expect(await rules.closeSprint(people.master, sprint.id, [...rest, toBacklog(accepted.key)], clock.now())).toEqual({ ok: false, refusal: "ItemDone" });
    expect(await rules.closeSprint(people.master, sprint.id, [...rest, toBacklog(outside.key)], clock.now())).toEqual({ ok: false, refusal: "ItemNotInSprint" });
    expect(await rules.closeSprint(people.master, sprint.id, [...rest, toBacklog("NAK-99")], clock.now())).toEqual({ ok: false, refusal: "ItemNotInSprint" });
  });

  it("is refused for everyone but the Scrum Master of the Project", async () => {
    const people = await givenProject();
    const { sprint, working, waiting, inReview } = await givenSprintReadyToClose(people);
    const all = [toBacklog(working.key), toBacklog(waiting.key), toBacklog(inReview.key)];

    expect(await rules.closeSprint(people.owner, sprint.id, all, clock.now())).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.closeSprint(people.dev, sprint.id, all, clock.now())).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await rules.closeSprint(people.admin, sprint.id, all, clock.now())).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.closeSprint(people.outsider, sprint.id, all, clock.now())).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.closeSprint(people.master, 999999, all, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("is refused for a Sprint that is planned or already closed", async () => {
    const people = await givenProject();
    const { sprint, next, working, waiting, inReview } = await givenSprintReadyToClose(people);
    const all = [toBacklog(working.key), toBacklog(waiting.key), toBacklog(inReview.key)];

    expect(await rules.closeSprint(people.master, next.id, [], clock.now())).toEqual({ ok: false, refusal: "SprintNotActive" });
    await given("close", rules.closeSprint(people.master, sprint.id, all, clock.now()));
    expect(await rules.closeSprint(people.master, sprint.id, all, clock.now())).toEqual({ ok: false, refusal: "SprintClosed" });
  });

  it("never closes a Sprint by itself when its end date has passed", async () => {
    const people = await givenProject();
    const { sprint } = await givenSprintReadyToClose(people);
    clock.advanceDays(60);

    expect(await rules.listSprints(people.master, people.project.id)).toMatchObject({ ok: true, value: { sprints: [{ id: sprint.id, state: "active" }, {}] } });
  });
});

describe("work left in a closed Sprint", () => {
  it("can no longer be accepted, moved on the Board, or reassigned", async () => {
    const people = await givenProject();
    const { sprint, accepted, inReview, working, waiting } = await givenSprintReadyToClose(people);
    await given("close", rules.closeSprint(people.master, sprint.id, [toBacklog(inReview.key), toBacklog(working.key), toBacklog(waiting.key)], clock.now()));

    expect(await rules.acceptWorkItem(people.owner, inReview.key, clock.now())).toEqual({ ok: false, refusal: "ItemNotInReview" });
    expect(await rules.acceptWorkItem(people.owner, accepted.key, clock.now())).toEqual({ ok: false, refusal: "ItemDone" });
    expect(await rules.moveWorkItem(people.master, accepted.key, "in_progress", clock.now())).toEqual({ ok: false, refusal: "ItemNotInActiveSprint" });
    expect(await rules.assignWorkItem(people.master, accepted.key, people.tester.id, clock.now())).toEqual({ ok: false, refusal: "SprintClosed" });
  });
});

describe("Sprints past their end date", () => {
  it("lists the active Sprints whose end date is before today in Phnom Penh, and no others", async () => {
    const people = await givenProject();
    const { sprint, next } = await givenSprintReadyToClose(people);
    const lastDay = new Date("2026-03-15T16:59:59.000Z");
    const nextDay = new Date("2026-03-15T17:00:00.000Z");

    expect(await rules.listSprintsPastEnd(lastDay)).toEqual([]);
    expect(await rules.listSprintsPastEnd(nextDay)).toEqual([
      { id: sprint.id, projectId: people.project.id, name: "Sprint 1", endDate: "2026-03-15", scrumMasterId: people.master.id },
    ]);
    await db.sprint.update({ where: { id: next.id }, data: { state: "closed" } });
    await db.sprint.update({ where: { id: sprint.id }, data: { state: "closed" } });
    expect(await rules.listSprintsPastEnd(nextDay)).toEqual([]);
  });
});
