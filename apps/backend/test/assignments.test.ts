import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenProject, givenReadyBug, givenReadyStory, givenTask, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

describe("assigning a Work Item", () => {
  it("lets the Scrum Master give a Story, a Bug, and a Task each one Assignee", async () => {
    const people = await givenProject();
    const story = await givenReadyStory(people);
    const bug = await givenReadyBug(people);
    const task = await givenTask(people, story.key);

    const assignedStory = await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());
    const assignedBug = await rules.assignWorkItem(people.master, bug.key, people.tester.id, clock.now());
    const assignedTask = await rules.assignWorkItem(people.master, task.key, people.tester.id, clock.now());

    expect(assignedStory).toMatchObject({ ok: true, value: { type: "story", assignee: { id: people.dev.id, name: "Dev Member" }, canAssign: true } });
    expect(assignedBug).toMatchObject({ ok: true, value: { type: "bug", assignee: { id: people.tester.id, name: "Tess Tester" } } });
    expect(assignedTask).toMatchObject({ ok: true, value: { type: "task", assignee: { id: people.tester.id } } });
  });

  it("shows the Assignee to every member, and shows who may change it", async () => {
    const people = await givenProject();
    const story = await givenReadyStory(people);
    await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());

    const asDev = await rules.showWorkItem(people.dev, story.key);
    const asOwner = await rules.showWorkItem(people.owner, story.key);

    expect(asDev).toMatchObject({ ok: true, value: { assignee: { id: people.dev.id }, canAssign: false } });
    expect(asOwner).toMatchObject({ ok: true, value: { canAssign: false } });
  });

  it("lists a Story's Tasks with their Assignees", async () => {
    const people = await givenProject();
    const story = await givenReadyStory(people);
    const task = await givenTask(people, story.key);
    await rules.assignWorkItem(people.master, task.key, people.tester.id, clock.now());

    const shown = await rules.showWorkItem(people.dev, story.key);

    expect(shown).toMatchObject({
      ok: true,
      value: { tasks: [{ key: task.key, assignee: { id: people.tester.id, name: "Tess Tester" } }] },
    });
  });

  it("changes the Assignee and records each change in the history, and nothing when it stays the same", async () => {
    const people = await givenProject();
    const story = await givenReadyStory(people);

    await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());
    await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now());
    const changed = await rules.assignWorkItem(people.master, story.key, people.tester.id, clock.now());

    expect(changed.ok && changed.value.history.filter((event) => event.kind === "assignee_changed")).toEqual([
      expect.objectContaining({ kind: "assignee_changed", oldValue: null, newValue: { id: people.dev.id, name: "Dev Member" } }),
      expect.objectContaining({
        kind: "assignee_changed",
        actor: { id: people.master.id, name: "Sam Master" },
        oldValue: { id: people.dev.id, name: "Dev Member" },
        newValue: { id: people.tester.id, name: "Tess Tester" },
      }),
    ]);
  });

  it("refuses everyone but the Scrum Master, as ADR 0001 records", async () => {
    const people = await givenProject();
    const story = await givenReadyStory(people);
    const assign = (actor: People["owner"]) => rules.assignWorkItem(actor, story.key, actor.id, clock.now());

    expect(await assign(people.owner)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await assign(people.dev)).toEqual({ ok: false, refusal: "NotScrumMaster" });
    expect(await assign(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await assign(people.admin)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rules.assignWorkItem(people.master, "NAK-99", people.dev.id, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("accepts only active Team Members of the Project as Assignees", async () => {
    const people = await givenProject();
    const story = await givenReadyStory(people);
    await rules.removeTeamMember(people.master, people.project.id, people.tester.id, clock.now());
    await rules.deactivatePerson(people.admin, people.dev.id, clock.now());
    const assign = (personId: number) => rules.assignWorkItem(people.master, story.key, personId, clock.now());
    const refused = { ok: false, refusal: "AssigneeNotTeamMember" };

    expect(await assign(people.owner.id)).toEqual(refused);
    expect(await assign(people.master.id)).toEqual(refused);
    expect(await assign(people.outsider.id)).toEqual(refused);
    expect(await assign(people.tester.id)).toEqual(refused);
    expect(await assign(people.dev.id)).toEqual(refused);
    expect(await assign(9999)).toEqual(refused);
  });

  it("refuses an Epic and an Archived item", async () => {
    const people = await givenProject();
    const epic = await rules.createEpic(people.owner, people.project.id, { title: "Accounts", description: "" }, clock.now());
    const story = await givenReadyStory(people);
    await rules.archiveWorkItem(people.master, story.key, clock.now());

    expect(epic.ok && (await rules.assignWorkItem(people.master, epic.value.key, people.dev.id, clock.now()))).toEqual({
      ok: false,
      refusal: "EpicsHaveNoAssignee",
    });
    expect(await rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now())).toEqual({ ok: false, refusal: "ItemArchived" });
  });
});
