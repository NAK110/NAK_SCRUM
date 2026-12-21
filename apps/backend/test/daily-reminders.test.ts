import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenStoryInSprint, givenTask, type People } from "./fixtures";
import { createClock, db, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const at = (iso: string) => new Date(iso);
const reminderKinds = ["due_tomorrow", "overdue", "sprint_past_end"];

async function given<T>(step: string, result: Promise<{ ok: true; value: T } | { ok: false; refusal: string }>): Promise<T> {
  const settled = await result;
  if (!settled.ok) throw new Error(`could not ${step}: ${settled.refusal}`);
  return settled.value;
}

async function plan(people: People, key: string, assignee: { id: number }, dueDate: string) {
  await given("assign", rules.assignWorkItem(people.master, key, assignee.id, clock.now()));
  await given("set the Timeline", rules.setTimeline(people.master, key, { startDate: "2026-03-02", dueDate }, clock.now()));
}

// * Sprint 1 runs from 2026-03-02 to 2026-03-15.
async function givenActiveStory(people: People, dueDate: string, title = "Reset my password") {
  const sprint = await givenPlannedSprint(people);
  const story = await givenStoryInSprint(people, sprint.id, title);
  await plan(people, story.key, people.dev, dueDate);
  await given("start the Sprint", rules.startSprint(people.master, sprint.id, clock.now()));
  return { sprint, story };
}

type Person = People["dev"];

async function remindersOf(person: Person) {
  const shown = await given("list notifications", rules.listNotifications(person));
  return shown.notifications
    .filter((notification) => reminderKinds.includes(notification.kind))
    .map((notification) => ({ kind: notification.kind, key: notification.workItem?.key ?? null, sprint: notification.sprint?.name ?? null, actor: notification.actor }));
}

async function kindsOn(person: Person, now: string) {
  await db.notification.deleteMany({ where: { kind: { in: reminderKinds as never[] } } });
  await rules.sendDailyReminders(at(now));
  return (await remindersOf(person)).map((reminder) => reminder.kind);
}

describe("due tomorrow", () => {
  it("notifies the Assignee, and no one else, the day before the due date", async () => {
    const people = await givenProject();
    const { story } = await givenActiveStory(people, "2026-03-06");

    await rules.sendDailyReminders(at("2026-03-05T01:00:00.000Z"));

    expect(await remindersOf(people.dev)).toEqual([{ kind: "due_tomorrow", key: story.key, sprint: null, actor: null }]);
    expect(await remindersOf(people.master)).toEqual([]);
    expect(await remindersOf(people.owner)).toEqual([]);
  });

  it("does not remind two days before, on the due day, or for an item with no due date", async () => {
    const people = await givenProject();
    const { story } = await givenActiveStory(people, "2026-03-06");
    const undated = await givenTask(people, story.key, "No date");
    await given("assign", rules.assignWorkItem(people.master, undated.key, people.dev.id, clock.now()));

    expect(await kindsOn(people.dev, "2026-03-04T01:00:00.000Z")).toEqual([]);
    expect(await kindsOn(people.dev, "2026-03-06T01:00:00.000Z")).toEqual([]);
  });

  it("changes day at midnight in Phnom Penh, which is 17:00 UTC", async () => {
    const people = await givenProject();
    await givenActiveStory(people, "2026-03-06");

    expect(await kindsOn(people.dev, "2026-03-04T16:59:59.999Z")).toEqual([]);
    expect(await kindsOn(people.dev, "2026-03-04T17:00:00.000Z")).toEqual(["due_tomorrow"]);
    expect(await kindsOn(people.dev, "2026-03-05T16:59:59.999Z")).toEqual(["due_tomorrow"]);
    expect(await kindsOn(people.dev, "2026-03-05T17:00:00.000Z")).toEqual([]);
  });

  it("reminds about a Task through its own due date", async () => {
    const people = await givenProject();
    const { story } = await givenActiveStory(people, "2026-03-10");
    const task = await givenTask(people, story.key, "Send the link");
    await given("assign the Task", rules.assignWorkItem(people.master, task.key, people.tester.id, clock.now()));
    await given("set the Task's Timeline", rules.setTimeline(people.master, task.key, { startDate: "2026-03-02", dueDate: "2026-03-06" }, clock.now()));

    await rules.sendDailyReminders(at("2026-03-05T01:00:00.000Z"));

    expect(await remindersOf(people.tester)).toEqual([{ kind: "due_tomorrow", key: task.key, sprint: null, actor: null }]);
  });
});

describe("overdue", () => {
  it("notifies the Assignee and the Scrum Master, and no one else", async () => {
    const people = await givenProject();
    const { story } = await givenActiveStory(people, "2026-03-06");

    await rules.sendDailyReminders(at("2026-03-07T01:00:00.000Z"));

    const expected = [{ kind: "overdue", key: story.key, sprint: null, actor: null }];
    expect(await remindersOf(people.dev)).toEqual(expected);
    expect(await remindersOf(people.master)).toEqual(expected);
    expect(await remindersOf(people.owner)).toEqual([]);
    expect(await remindersOf(people.tester)).toEqual([]);
  });

  it("becomes true at midnight in Phnom Penh after the due date", async () => {
    const people = await givenProject();
    await givenActiveStory(people, "2026-03-06");

    expect(await kindsOn(people.dev, "2026-03-06T16:59:59.999Z")).toEqual([]);
    expect(await kindsOn(people.dev, "2026-03-06T17:00:00.000Z")).toEqual(["overdue"]);
    expect(await kindsOn(people.master, "2026-03-06T17:00:00.000Z")).toEqual(["overdue"]);
  });
});

describe("a Sprint past its end date", () => {
  it("notifies the Scrum Master, and no one else, once the end date has passed", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveStory(people, "2026-03-10");

    await rules.sendDailyReminders(at("2026-03-16T01:00:00.000Z"));

    expect(await remindersOf(people.master)).toEqual(
      expect.arrayContaining([{ kind: "sprint_past_end", key: null, sprint: sprint.name, actor: null }]),
    );
    expect((await remindersOf(people.dev)).map((reminder) => reminder.kind)).not.toContain("sprint_past_end");
    expect(await remindersOf(people.owner)).toEqual([]);
  });

  it("starts after the last day, at midnight in Phnom Penh", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveStory(people, "2026-03-10");
    const sprintKinds = async (now: string) => (await kindsOn(people.master, now)).filter((kind) => kind === "sprint_past_end");

    expect(await sprintKinds("2026-03-15T16:59:59.999Z")).toEqual([]);
    expect(await sprintKinds("2026-03-15T17:00:00.000Z")).toEqual(["sprint_past_end"]);
    expect(sprint.endDate).toBe("2026-03-15");
  });

  it("stops once the Sprint is closed, and ignores a Sprint that never started", async () => {
    const people = await givenProject();
    const { sprint } = await givenActiveStory(people, "2026-03-10");
    await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    await db.sprint.update({ where: { id: sprint.id }, data: { state: "closed", closedAt: clock.now() } });

    expect(await kindsOn(people.master, "2026-04-20T01:00:00.000Z")).toEqual([]);
  });
});

describe("who gets no reminder", () => {
  it("skips Done and Archived items, unassigned items, and items outside an active Sprint", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const finished = await givenStoryInSprint(people, sprint.id, "Finished");
    const dropped = await givenStoryInSprint(people, sprint.id, "Dropped");
    const unassigned = await givenStoryInSprint(people, sprint.id, "Unassigned");
    for (const story of [finished, dropped, unassigned]) await plan(people, story.key, people.dev, "2026-03-06");
    await given("start the Sprint", rules.startSprint(people.master, sprint.id, clock.now()));
    const idOf = async (key: string) => (await db.workItem.findFirstOrThrow({ where: { number: Number(key.split("-")[1]) } })).id;
    await db.workItem.update({ where: { id: await idOf(finished.key) }, data: { status: "done" } });
    await db.workItem.update({ where: { id: await idOf(dropped.key) }, data: { archivedAt: clock.now() } });
    await db.workItem.update({ where: { id: await idOf(unassigned.key) }, data: { assigneeId: null } });
    const planned = await givenPlannedSprint(people, { name: "Sprint 2", startDate: "2026-03-16" });
    const later = await givenStoryInSprint(people, planned.id, "Later");
    await given("assign", rules.assignWorkItem(people.master, later.key, people.dev.id, clock.now()));
    await db.workItem.update({ where: { id: await idOf(later.key) }, data: { startDate: new Date("2026-03-02T00:00:00.000Z"), dueDate: new Date("2026-03-06T00:00:00.000Z") } });

    expect(await kindsOn(people.dev, "2026-03-05T01:00:00.000Z")).toEqual([]);
    expect(await kindsOn(people.dev, "2026-03-07T01:00:00.000Z")).toEqual([]);
    expect(await kindsOn(people.master, "2026-03-07T01:00:00.000Z")).toEqual([]);
  });

  it("skips a deactivated Assignee but still tells the Scrum Master about an overdue item", async () => {
    const people = await givenProject();
    await givenActiveStory(people, "2026-03-06");
    await given("deactivate", rules.deactivatePerson(people.admin, people.dev.id, clock.now()));

    expect(await kindsOn(people.dev, "2026-03-05T01:00:00.000Z")).toEqual([]);
    expect(await kindsOn(people.dev, "2026-03-07T01:00:00.000Z")).toEqual([]);
    expect(await kindsOn(people.master, "2026-03-07T01:00:00.000Z")).toEqual(["overdue"]);
  });

  it("skips a deactivated Scrum Master", async () => {
    const people = await givenProject();
    await givenActiveStory(people, "2026-03-06");
    await given("deactivate", rules.deactivatePerson(people.admin, people.master.id, clock.now()));

    expect(await kindsOn(people.dev, "2026-03-07T01:00:00.000Z")).toEqual(["overdue"]);
    expect(await kindsOn(people.master, "2026-03-16T01:00:00.000Z")).toEqual([]);
  });
});

describe("running the job again", () => {
  it("creates nothing the second time on the same day, even a few hours later", async () => {
    const people = await givenProject();
    await givenActiveStory(people, "2026-03-06");

    await rules.sendDailyReminders(at("2026-03-07T01:00:00.000Z"));
    const first = await db.notification.count({ where: { kind: "overdue" } });
    await rules.sendDailyReminders(at("2026-03-07T01:00:00.000Z"));
    await rules.sendDailyReminders(at("2026-03-07T15:30:00.000Z"));

    expect(first).toBe(2);
    expect(await db.notification.count({ where: { kind: "overdue" } })).toBe(first);
  });

  it("sends a reminder that is still true again the next day, and a due tomorrow reminder only once", async () => {
    const people = await givenProject();
    await givenActiveStory(people, "2026-03-06");

    await rules.sendDailyReminders(at("2026-03-05T01:00:00.000Z"));
    await rules.sendDailyReminders(at("2026-03-06T01:00:00.000Z"));
    await rules.sendDailyReminders(at("2026-03-07T01:00:00.000Z"));
    await rules.sendDailyReminders(at("2026-03-08T01:00:00.000Z"));

    expect((await remindersOf(people.dev)).map((reminder) => reminder.kind).sort()).toEqual(["due_tomorrow", "overdue", "overdue"]);
    expect((await remindersOf(people.master)).map((reminder) => reminder.kind)).toEqual(["overdue", "overdue"]);
  });

  it("counts the day in Phnom Penh time, not UTC", async () => {
    const people = await givenProject();
    await givenActiveStory(people, "2026-03-06");

    await rules.sendDailyReminders(at("2026-03-06T18:00:00.000Z"));
    await rules.sendDailyReminders(at("2026-03-07T16:00:00.000Z"));
    expect(await db.notification.count({ where: { kind: "overdue" } })).toBe(2);

    await rules.sendDailyReminders(at("2026-03-07T17:00:00.000Z"));
    expect(await db.notification.count({ where: { kind: "overdue" } })).toBe(4);
  });
});
