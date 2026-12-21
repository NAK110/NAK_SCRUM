import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenReadyStory, givenStoryInSprint, givenTask, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const timeline = { startDate: "2026-03-02", dueDate: "2026-03-06" };

async function assign(people: People, key: string, assignee: { id: number }) {
  const assigned = await rules.assignWorkItem(people.master, key, assignee.id, clock.now());
  if (!assigned.ok) throw new Error(`could not assign ${key}: ${assigned.refusal}`);
  const set = await rules.setTimeline(people.master, key, timeline, clock.now());
  if (!set.ok) throw new Error(`could not set the Timeline of ${key}: ${set.refusal}`);
}

async function givenActiveSprint(people: People) {
  const sprint = await givenPlannedSprint(people);
  const story = await givenStoryInSprint(people, sprint.id, "Reset my password");
  await assign(people, story.key, people.dev);
  const started = await rules.startSprint(people.master, sprint.id, clock.now());
  if (!started.ok) throw new Error(`could not start the Sprint: ${started.refusal}`);
  return { sprint, story };
}

const block = (actor: People["dev"], key: string, reason = "Waiting for the staging server") =>
  rules.markBlocked(actor, key, reason, clock.now());
const unblock = (actor: People["dev"], key: string) => rules.removeBlocked(actor, key, clock.now());

const blockedReasonOf = async (key: string) =>
  (await db.workItem.findFirstOrThrow({ where: { number: Number(key.split("-")[1]) } })).blockedReason;

describe("marking an item Blocked", () => {
  it("lets the Assignee set the mark with a reason without changing the Status, and records it with its Sprint", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenActiveSprint(people);
    await rules.moveWorkItem(people.dev, story.key, "in_progress", clock.now());

    const blocked = await block(people.dev, story.key);

    expect(blocked).toMatchObject({
      ok: true,
      value: { key: story.key, status: "in_progress", blockedReason: "Waiting for the staging server", canSetBlocked: true },
    });
    expect(await db.historyEvent.findMany({ where: { kind: "blocked" } })).toMatchObject([
      {
        actorId: people.dev.id,
        occurredAt: clock.now(),
        oldValue: null,
        newValue: { reason: "Waiting for the staging server", sprint: { id: sprint.id, name: "Sprint 1" } },
      },
    ]);
  });

  it("trims the reason and refuses a blank one", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);

    expect(await block(people.dev, story.key, "   ")).toEqual({ ok: false, refusal: "BlockedReasonRequired" });
    expect(await block(people.dev, story.key, "x".repeat(1001))).toEqual({ ok: false, refusal: "BlockedReasonRequired" });
    expect(await blockedReasonOf(story.key)).toBeNull();

    expect(await block(people.dev, story.key, "  No access to the server \n")).toMatchObject({
      ok: true,
      value: { blockedReason: "No access to the server" },
    });
  });

  it("lets the Scrum Master mark an item assigned to someone else", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);

    expect(await block(people.master, story.key)).toMatchObject({ ok: true, value: { blockedReason: "Waiting for the staging server" } });
  });

  it("refuses another Team Member, the Product Owner, and a person outside the Project", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);

    expect(await block(people.tester, story.key)).toEqual({ ok: false, refusal: "NotAssigneeOrScrumMaster" });
    expect(await block(people.owner, story.key)).toEqual({ ok: false, refusal: "NotAssigneeOrScrumMaster" });
    expect(await block(people.outsider, story.key)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await block(people.dev, "NAK-99")).toEqual({ ok: false, refusal: "NotFound" });
    expect(await blockedReasonOf(story.key)).toBeNull();
  });

  it("refuses an item that is already Blocked, so a second reason doesn't hide the first", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    await block(people.dev, story.key);

    expect(await block(people.master, story.key, "Another reason")).toEqual({ ok: false, refusal: "ItemAlreadyBlocked" });
    expect(await blockedReasonOf(story.key)).toBe("Waiting for the staging server");
    expect(await db.historyEvent.count({ where: { kind: "blocked" } })).toBe(1);
  });

  it("refuses an Archived item, an item outside an active Sprint, an Epic, and a Done Task", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    const task = await givenTask(people, story.key);
    await rules.assignWorkItem(people.master, task.key, people.dev.id, clock.now());
    const planned = await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    const later = await givenStoryInSprint(people, planned.id, "Later");
    const backlog = await givenReadyStory(people, "In the Backlog");
    const epic = await rules.createEpic(people.owner, people.project.id, { title: "Accounts", description: "" }, clock.now());
    if (!epic.ok) throw new Error(epic.refusal);

    expect(await block(people.master, later.key)).toEqual({ ok: false, refusal: "ItemNotInActiveSprint" });
    expect(await block(people.master, backlog.key)).toEqual({ ok: false, refusal: "ItemNotInActiveSprint" });
    expect(await block(people.master, epic.value.key)).toEqual({ ok: false, refusal: "ItemNotInActiveSprint" });

    await rules.moveWorkItem(people.dev, task.key, "done", clock.now());
    expect(await block(people.dev, task.key)).toEqual({ ok: false, refusal: "ItemAlreadyDone" });

    await db.workItem.updateMany({ where: { number: 1 }, data: { archivedAt: clock.now() } });
    expect(await block(people.master, story.key)).toEqual({ ok: false, refusal: "ItemArchived" });
  });

  it("marks a Task through its Story's active Sprint", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    const task = await givenTask(people, story.key);
    await rules.assignWorkItem(people.master, task.key, people.tester.id, clock.now());

    expect(await block(people.tester, task.key, "Needs a design")).toMatchObject({
      ok: true,
      value: { type: "task", blockedReason: "Needs a design" },
    });
  });

  it("keeps the item in its Board column and shows the mark and reason on its card", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    await rules.moveWorkItem(people.dev, story.key, "in_progress", clock.now());
    await block(people.dev, story.key);

    const board = await rules.showBoard(people.owner, people.project.id, {});

    expect(board).toMatchObject({
      ok: true,
      value: { cards: [{ key: story.key, status: "in_progress", blockedReason: "Waiting for the staging server" }] },
    });
  });

  it("shows the mark, the reason, and the history on the Work Item page", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    await block(people.dev, story.key);

    expect(await rules.showWorkItem(people.tester, story.key)).toMatchObject({
      ok: true,
      value: {
        blockedReason: "Waiting for the staging server",
        canSetBlocked: false,
        history: expect.arrayContaining([expect.objectContaining({ kind: "blocked" })]),
      },
    });
    expect(await rules.showWorkItem(people.dev, story.key)).toMatchObject({ ok: true, value: { canSetBlocked: true } });
  });
});

describe("removing the Blocked mark", () => {
  it("lets the Assignee and the Scrum Master remove it and records it", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenActiveSprint(people);
    await block(people.dev, story.key);

    expect(await unblock(people.master, story.key)).toMatchObject({ ok: true, value: { blockedReason: null } });

    await block(people.dev, story.key, "Again");
    expect(await unblock(people.dev, story.key)).toMatchObject({ ok: true, value: { blockedReason: null } });
    expect(await db.historyEvent.findMany({ where: { kind: "unblocked" }, orderBy: { id: "asc" } })).toMatchObject([
      {
        actorId: people.master.id,
        oldValue: { reason: "Waiting for the staging server", sprint: { id: sprint.id, name: "Sprint 1" } },
        newValue: null,
      },
      { actorId: people.dev.id, oldValue: { reason: "Again" } },
    ]);
  });

  it("refuses another Team Member and leaves the mark", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    await block(people.dev, story.key);

    expect(await unblock(people.tester, story.key)).toEqual({ ok: false, refusal: "NotAssigneeOrScrumMaster" });
    expect(await blockedReasonOf(story.key)).toBe("Waiting for the staging server");
  });

  it("changes nothing and records nothing when the item isn't Blocked", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);

    expect(await unblock(people.dev, story.key)).toMatchObject({ ok: true, value: { blockedReason: null } });
    expect(await db.historyEvent.count({ where: { kind: "unblocked" } })).toBe(0);
  });
});
