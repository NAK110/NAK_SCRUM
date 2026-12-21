import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenReadyBug, givenReadyStory, givenStoryInSprint, givenTask, type People } from "./fixtures";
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

describe("showing the Board", () => {
  it("shows no Sprint and no cards while the Project has no active Sprint", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    await givenStoryInSprint(people, sprint.id);

    expect(await rules.showBoard(people.dev, people.project.id, {})).toEqual({
      ok: true,
      value: { sprint: null, people: [], cards: [] },
    });
  });

  it("shows each Story, Bug, and Task of the active Sprint with its key, title, Assignee, due date, and Story Points", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenActiveSprint(people);
    const task = await givenTask(people, story.key, "Send the link");

    const board = await rules.showBoard(people.owner, people.project.id, {});

    expect(board).toEqual({
      ok: true,
      value: {
        sprint: { id: sprint.id, name: "Sprint 1", goal: sprint.goal, startDate: "2026-03-02", endDate: "2026-03-15" },
        people: [{ id: people.dev.id, name: "Dev Member" }],
        cards: [
          {
            key: story.key,
            title: "Reset my password",
            type: "story",
            status: "to_do",
            assignee: { id: people.dev.id, name: "Dev Member" },
            dueDate: "2026-03-06",
            storyPoints: 5,
            storyKey: null,
            blockedReason: null,
            canMove: false,
          },
          {
            key: task.key,
            title: "Send the link",
            type: "task",
            status: "to_do",
            assignee: null,
            dueDate: null,
            storyPoints: null,
            storyKey: story.key,
            blockedReason: null,
            canMove: false,
          },
        ],
      },
    });
  });

  it("leaves out Archived items and the Backlog and planned Sprints", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    const archivedTask = await givenTask(people, story.key, "Dropped");
    await db.workItem.updateMany({ where: { number: Number(archivedTask.key.split("-")[1]) }, data: { archivedAt: clock.now() } });
    const planned = await rules.createSprint(people.master, people.project.id, { name: "Sprint 2", goal: "Later", startDate: "2026-03-16" });
    if (!planned.ok) throw new Error(planned.refusal);
    const later = await givenReadyBug(people);
    await rules.addToSprint(people.master, planned.value.id, later.key, { now: clock.now() });
    await givenReadyStory(people, "In the Backlog");

    const board = await rules.showBoard(people.dev, people.project.id, {});

    expect(board).toMatchObject({ ok: true, value: { cards: [{ key: story.key }] } });
  });

  it("lets a Team Member move their own cards, and the Scrum Master move every card", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    const task = await givenTask(people, story.key);

    const canMove = async (actor: People["dev"]) => {
      const board = await rules.showBoard(actor, people.project.id, {});
      if (!board.ok) throw new Error(board.refusal);
      return board.value.cards.map((card) => card.canMove);
    };

    expect(task.key).toBeDefined();
    expect(await canMove(people.dev)).toEqual([true, false]);
    expect(await canMove(people.tester)).toEqual([false, false]);
    expect(await canMove(people.master)).toEqual([true, true]);
    expect(await canMove(people.owner)).toEqual([false, false]);
  });

  it("filters the cards by person but keeps everyone in the list of people", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    const task = await givenTask(people, story.key);
    await rules.assignWorkItem(people.master, task.key, people.tester.id, clock.now());

    const board = await rules.showBoard(people.master, people.project.id, { assigneeId: people.tester.id });

    expect(board).toMatchObject({
      ok: true,
      value: {
        people: [
          { id: people.dev.id, name: "Dev Member" },
          { id: people.tester.id, name: "Tess Tester" },
        ],
        cards: [{ key: task.key }],
      },
    });
  });

  it("is open to every member of the Project and to an Administrator, and to nobody else", async () => {
    const people = await givenProject();
    await givenActiveSprint(people);

    expect((await rules.showBoard(people.tester, people.project.id, {})).ok).toBe(true);
    expect((await rules.showBoard(people.admin, people.project.id, {})).ok).toBe(true);
    expect(await rules.showBoard(people.outsider, people.project.id, {})).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.showBoard(people.dev, 9999, {})).toEqual({ ok: false, refusal: "NotFound" });
  });
});

const move = (actor: People["dev"], key: string, status: "to_do" | "in_progress" | "in_review" | "done") =>
  rules.moveWorkItem(actor, key, status, clock.now());

const statusOf = async (key: string) =>
  (await db.workItem.findFirstOrThrow({ where: { number: Number(key.split("-")[1]) } })).status;

describe("moving a card", () => {
  it("lets the Assignee start the Story and records the change with its Sprint", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenActiveSprint(people);

    const moved = await move(people.dev, story.key, "in_progress");

    expect(moved).toMatchObject({ ok: true, value: { key: story.key, status: "in_progress", canMove: true } });
    const history = await db.historyEvent.findMany({ where: { kind: "status_changed" } });
    expect(history).toMatchObject([
      {
        actorId: people.dev.id,
        occurredAt: clock.now(),
        oldValue: { status: "to_do", sprint: { id: sprint.id, name: "Sprint 1" } },
        newValue: { status: "in_progress", sprint: { id: sprint.id, name: "Sprint 1" } },
      },
    ]);
  });

  it("shows the change in the item's history", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    await move(people.dev, story.key, "in_progress");

    const shown = await rules.showWorkItem(people.dev, story.key);

    expect(shown).toMatchObject({ ok: true, value: { status: "in_progress", history: expect.arrayContaining([expect.objectContaining({ kind: "status_changed" })]) } });
  });

  it("changes nothing and records nothing when the card is already in that column", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);

    expect(await move(people.dev, story.key, "to_do")).toMatchObject({ ok: true, value: { status: "to_do" } });
    expect(await db.historyEvent.count({ where: { kind: "status_changed" } })).toBe(0);
  });

  it("lets the Scrum Master move a card assigned to someone else", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);

    expect(await move(people.master, story.key, "in_progress")).toMatchObject({ ok: true, value: { status: "in_progress" } });
  });

  it("refuses a Team Member who isn't the Assignee, the Product Owner, and a person outside the Project", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);

    expect(await move(people.tester, story.key, "in_progress")).toEqual({ ok: false, refusal: "NotAssigneeOrScrumMaster" });
    expect(await move(people.owner, story.key, "in_progress")).toEqual({ ok: false, refusal: "NotAssigneeOrScrumMaster" });
    expect(await move(people.outsider, story.key, "in_progress")).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await move(people.admin, story.key, "in_progress")).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await statusOf(story.key)).toBe("to_do");
  });

  it("refuses an unknown key and an item that isn't in an active Sprint", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const planned = await givenStoryInSprint(people, sprint.id);
    await assign(people, planned.key, people.dev);
    const backlog = await givenReadyStory(people, "In the Backlog");

    expect(await move(people.master, "NAK-99", "in_progress")).toEqual({ ok: false, refusal: "NotFound" });
    expect(await move(people.master, planned.key, "in_progress")).toEqual({ ok: false, refusal: "ItemNotInActiveSprint" });
    expect(await move(people.master, backlog.key, "in_progress")).toEqual({ ok: false, refusal: "ItemNotInActiveSprint" });
  });

  it("refuses a Task whose Story is in a planned Sprint", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenStoryInSprint(people, sprint.id);
    const task = await givenTask(people, story.key);

    expect(await move(people.master, task.key, "in_progress")).toEqual({ ok: false, refusal: "ItemNotInActiveSprint" });
  });

  it("refuses an Archived item", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    await db.workItem.updateMany({ where: { number: 1 }, data: { archivedAt: clock.now() } });

    expect(await move(people.master, story.key, "in_progress")).toEqual({ ok: false, refusal: "ItemArchived" });
  });
});

describe("moving a Story to In Review", () => {
  it("is refused while a Task is open, and lists the open Tasks", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    const finished = await givenTask(people, story.key, "Done already");
    const open = await givenTask(people, story.key, "Still to do");
    const started = await givenTask(people, story.key, "Under way");
    await rules.assignWorkItem(people.master, finished.key, people.dev.id, clock.now());
    await move(people.dev, finished.key, "done");
    await move(people.master, started.key, "in_progress");

    const refused = await move(people.dev, story.key, "in_review");

    expect(refused).toEqual({
      ok: false,
      refusal: "StoryHasOpenTasks",
      details: { openTasks: [{ key: open.key, title: "Still to do" }, { key: started.key, title: "Under way" }] },
    });
    expect(await statusOf(story.key)).toBe("to_do");
  });

  it("works once every Task is Done, and doesn't count an Archived Task", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    const task = await givenTask(people, story.key);
    const dropped = await givenTask(people, story.key, "Dropped");
    await db.workItem.updateMany({ where: { number: Number(dropped.key.split("-")[1]) }, data: { archivedAt: clock.now() } });
    await move(people.master, task.key, "done");

    expect(await move(people.dev, story.key, "in_review")).toMatchObject({ ok: true, value: { status: "in_review" } });
  });

  it("works for a Story with no Tasks", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);

    expect(await move(people.dev, story.key, "in_review")).toMatchObject({ ok: true, value: { status: "in_review" } });
  });
});

describe("what the Board leaves to Acceptance", () => {
  it("refuses to move a Story or a Bug to Done, even for the Scrum Master", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    await move(people.dev, story.key, "in_review");

    expect(await move(people.dev, story.key, "done")).toEqual({ ok: false, refusal: "AcceptanceRequired" });
    expect(await move(people.master, story.key, "done")).toEqual({ ok: false, refusal: "AcceptanceRequired" });
    expect(await statusOf(story.key)).toBe("in_review");
  });

  it("refuses to move a Story or a Bug out of In Review, which only the Product Owner's decision does", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    await move(people.dev, story.key, "in_review");

    expect(await move(people.dev, story.key, "in_progress")).toEqual({ ok: false, refusal: "StatusSetByAcceptance" });
    expect(await move(people.master, story.key, "to_do")).toEqual({ ok: false, refusal: "StatusSetByAcceptance" });
  });

  it("lets a Task be marked Done without Acceptance, and be reopened", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    const task = await givenTask(people, story.key);
    await rules.assignWorkItem(people.master, task.key, people.tester.id, clock.now());

    expect(await move(people.tester, task.key, "done")).toMatchObject({ ok: true, value: { status: "done" } });
    expect(await move(people.tester, task.key, "in_progress")).toMatchObject({ ok: true, value: { status: "in_progress" } });
  });

  it("refuses to move a Task of a Story that is In Review or Done", async () => {
    const people = await givenProject();
    const { story } = await givenActiveSprint(people);
    const task = await givenTask(people, story.key);
    await move(people.master, task.key, "done");
    await move(people.dev, story.key, "in_review");

    expect(await move(people.master, task.key, "in_progress")).toEqual({ ok: false, refusal: "StoryClosedToTaskMoves" });
    expect(await statusOf(task.key)).toBe("done");
  });
});

describe("a Bug on the Board", () => {
  it("moves to In Review without Tasks and can't go to Done", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const bug = await givenReadyBug(people);
    await rules.addToSprint(people.master, sprint.id, bug.key, { now: clock.now() });
    await assign(people, bug.key, people.tester);
    await rules.startSprint(people.master, sprint.id, clock.now());

    expect(await move(people.tester, bug.key, "in_review")).toMatchObject({ ok: true, value: { type: "bug", status: "in_review" } });
    expect(await move(people.tester, bug.key, "done")).toEqual({ ok: false, refusal: "AcceptanceRequired" });
  });
});

describe("creating a Task while its Story moves to In Review", () => {
  it("never leaves a Story In Review with an open Task", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await resetDatabase();
      const people = await givenProject();
      const { story } = await givenActiveSprint(people);

      const [moved, created] = await Promise.all([
        move(people.dev, story.key, "in_review"),
        rules.createTask(people.master, story.key, { title: "Late Task", description: "" }, clock.now()),
      ]);

      expect(moved.ok).not.toBe(created.ok);
      const storyRow = await db.workItem.findFirstOrThrow({ where: { number: 1 }, include: { tasks: true } });
      if (storyRow.status === "in_review") expect(storyRow.tasks.every((task) => task.status === "done")).toBe(true);
    }
  });
});
