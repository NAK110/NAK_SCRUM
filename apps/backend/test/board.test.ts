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
    await rules.addToSprint(people.master, planned.value.id, later.key);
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
