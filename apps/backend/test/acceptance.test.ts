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

async function givenActiveSprintWith(people: People, keys: string[], sprintId: number) {
  for (const key of keys) {
    await given("assign", rules.assignWorkItem(people.master, key, people.dev.id, clock.now()));
    await given("set the Timeline", rules.setTimeline(people.master, key, timeline, clock.now()));
  }
  await given("start the Sprint", rules.startSprint(people.master, sprintId, clock.now()));
}

async function givenStoryInReview(people: People) {
  const sprint = await givenPlannedSprint(people);
  const story = await givenStoryInSprint(people, sprint.id, "Reset my password");
  await givenActiveSprintWith(people, [story.key], sprint.id);
  await given("start the Story", rules.moveWorkItem(people.dev, story.key, "in_progress", clock.now()));
  await given("move the Story to In Review", rules.moveWorkItem(people.dev, story.key, "in_review", clock.now()));
  return { sprint, story };
}

const accept = (actor: People["owner"], key: string) => rules.acceptWorkItem(actor, key, clock.now());
const sendBack = (actor: People["owner"], key: string, body = "Needs the reset link to expire") =>
  rules.sendBackWorkItem(actor, key, { body, mentionIds: [] }, clock.now());

const statusOf = async (key: string) =>
  (await db.workItem.findFirstOrThrow({ where: { number: Number(key.split("-")[1]) } })).status;

describe("accepting a Story or Bug", () => {
  it("makes a Story in In Review Done and records who accepted it and when", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenStoryInReview(people);

    const accepted = await accept(people.owner, story.key);

    expect(accepted).toMatchObject({
      ok: true,
      value: {
        type: "story",
        status: "done",
        acceptance: { acceptedBy: { id: people.owner.id, name: "Olga Owner" }, acceptedAt: clock.now().toISOString() },
        canAccept: false,
      },
    });
    const history = await db.historyEvent.findMany({ where: { kind: "status_changed", newValue: { path: ["status"], equals: "done" } } });
    expect(history).toMatchObject([
      {
        actorId: people.owner.id,
        occurredAt: clock.now(),
        oldValue: { status: "in_review", sprint: { id: sprint.id, name: "Sprint 1" } },
        newValue: { status: "done", sprint: { id: sprint.id, name: "Sprint 1" } },
      },
    ]);
  });

  it("accepts a Bug the same way", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const bug = await givenReadyBug(people);
    await given("plan the Bug", rules.addToSprint(people.master, sprint.id, bug.key, { now: clock.now() }));
    await givenActiveSprintWith(people, [bug.key], sprint.id);
    await rules.moveWorkItem(people.dev, bug.key, "in_progress", clock.now());
    await rules.moveWorkItem(people.dev, bug.key, "in_review", clock.now());

    expect(await accept(people.owner, bug.key)).toMatchObject({
      ok: true,
      value: { type: "bug", status: "done", acceptance: { acceptedBy: { id: people.owner.id } } },
    });
  });

  it("shows the Product Owner that the item can be accepted, and nobody else", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    const canAccept = async (actor: People["owner"]) => {
      const shown = await rules.showWorkItem(actor, story.key);
      return shown.ok && shown.value.type === "story" && shown.value.canAccept;
    };

    expect(await canAccept(people.owner)).toBe(true);
    expect(await canAccept(people.master)).toBe(false);
    expect(await canAccept(people.dev)).toBe(false);
    expect(await canAccept(people.admin)).toBe(false);
  });

  it("refuses the Scrum Master, a Team Member, an Administrator, and an outsider, and leaves the item in review", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    expect(await accept(people.master, story.key)).toEqual({ ok: false, refusal: "NotProductOwner" });
    expect(await accept(people.dev, story.key)).toEqual({ ok: false, refusal: "NotProductOwner" });
    expect(await accept(people.admin, story.key)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await accept(people.outsider, story.key)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await accept(people.owner, "NAK-99")).toEqual({ ok: false, refusal: "NotFound" });
    expect(await statusOf(story.key)).toBe("in_review");
  });

  it("refuses an item that is not in In Review", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenStoryInSprint(people, sprint.id);
    await givenActiveSprintWith(people, [story.key], sprint.id);

    expect(await accept(people.owner, story.key)).toEqual({ ok: false, refusal: "ItemNotInReview" });
    await rules.moveWorkItem(people.dev, story.key, "in_progress", clock.now());
    expect(await accept(people.owner, story.key)).toEqual({ ok: false, refusal: "ItemNotInReview" });
  });

  it("refuses an Epic and a Task", async () => {
    const people = await givenProject();
    const story = await givenReadyStory(people);
    const task = await givenTask(people, story.key);
    const epic = await given("create the Epic", rules.createEpic(people.owner, people.project.id, { title: "Accounts", description: "" }, clock.now()));

    expect(await accept(people.owner, task.key)).toEqual({ ok: false, refusal: "OnlyStoriesAndBugsAreAccepted" });
    expect(await accept(people.owner, epic.key)).toEqual({ ok: false, refusal: "OnlyStoriesAndBugsAreAccepted" });
  });

  it("lets only one of two simultaneous acceptances through", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    const results = await Promise.all([accept(people.owner, story.key), accept(people.owner, story.key)]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toEqual({ ok: false, refusal: "ItemDone" });
    expect(await db.historyEvent.count({ where: { kind: "status_changed", newValue: { path: ["status"], equals: "done" } } })).toBe(1);
  });
});

describe("sending a Story or Bug back", () => {
  it("returns it to In Progress, keeps the required comment on the item, and records the change", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenStoryInReview(people);

    const sent = await sendBack(people.owner, story.key);

    expect(sent).toMatchObject({ ok: true, value: { type: "story", status: "in_progress", acceptance: null, canAccept: false } });
    const comments = await rules.showComments(people.dev, story.key);
    expect(comments).toMatchObject({
      ok: true,
      value: { comments: [{ body: "Needs the reset link to expire", author: { id: people.owner.id, name: "Olga Owner" } }] },
    });
    const history = await db.historyEvent.findMany({ where: { kind: "status_changed", actorId: people.owner.id } });
    expect(history).toMatchObject([
      {
        actorId: people.owner.id,
        oldValue: { status: "in_review", sprint: { id: sprint.id, name: "Sprint 1" } },
        newValue: { status: "in_progress", sprint: { id: sprint.id, name: "Sprint 1" } },
      },
    ]);
  });

  it("keeps the mentions of the comment", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    await rules.sendBackWorkItem(people.owner, story.key, { body: "@Dev Member please look", mentionIds: [people.dev.id] }, clock.now());

    expect(await rules.showComments(people.dev, story.key)).toMatchObject({
      ok: true,
      value: { comments: [{ mentions: [{ id: people.dev.id }] }] },
    });
  });

  it("refuses an empty comment and changes nothing", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    expect(await sendBack(people.owner, story.key, "   ")).toEqual({ ok: false, refusal: "InvalidComment" });
    expect(await rules.sendBackWorkItem(people.owner, story.key, { body: "Fix it", mentionIds: [people.outsider.id] }, clock.now())).toEqual({
      ok: false,
      refusal: "MentionNotProjectMember",
    });

    expect(await statusOf(story.key)).toBe("in_review");
    expect(await db.comment.count()).toBe(0);
    expect(await db.historyEvent.count({ where: { kind: "status_changed", actorId: people.owner.id } })).toBe(0);
  });

  it("refuses anyone but the Product Owner of the Project", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    expect(await sendBack(people.master, story.key)).toEqual({ ok: false, refusal: "NotProductOwner" });
    expect(await sendBack(people.dev, story.key)).toEqual({ ok: false, refusal: "NotProductOwner" });
    expect(await sendBack(people.admin, story.key)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await statusOf(story.key)).toBe("in_review");
  });

  it("lets the Assignee move the Story to In Review again", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);
    await sendBack(people.owner, story.key);

    expect(await rules.moveWorkItem(people.dev, story.key, "in_review", clock.now())).toMatchObject({ ok: true, value: { status: "in_review" } });
  });

  it("refuses an item that is not in In Review", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);
    await sendBack(people.owner, story.key);

    expect(await sendBack(people.owner, story.key)).toEqual({ ok: false, refusal: "ItemNotInReview" });
  });
});

describe("a Done Story or Bug", () => {
  it("can't be reopened by sending it back, accepting it again, or moving it on the Board", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);
    await accept(people.owner, story.key);
    clock.advanceDays(1);

    expect(await sendBack(people.owner, story.key)).toEqual({ ok: false, refusal: "ItemDone" });
    expect(await accept(people.owner, story.key)).toEqual({ ok: false, refusal: "ItemDone" });
    expect(await rules.moveWorkItem(people.master, story.key, "in_progress", clock.now())).toEqual({ ok: false, refusal: "StatusSetByAcceptance" });
    expect(await statusOf(story.key)).toBe("done");
    expect(await db.comment.count()).toBe(0);
  });
});

describe("an Epic's progress", () => {
  const epicOf = async (people: People, key: string) => {
    const shown = await rules.showWorkItem(people.owner, key);
    if (!shown.ok || shown.value.type !== "epic") throw new Error("expected an Epic");
    return shown.value;
  };

  async function givenEpicWithStory(people: People) {
    const epic = await given("create the Epic", rules.createEpic(people.owner, people.project.id, { title: "Accounts", description: "" }, clock.now()));
    const sprint = await givenPlannedSprint(people);
    const story = await given(
      "create the Story",
      rules.createStory(
        people.owner,
        people.project.id,
        { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"], epicKey: epic.key },
        clock.now(),
      ),
    );
    await given("estimate", rules.setStoryPoints(people.master, story.key, 5, clock.now()));
    await given("plan", rules.addToSprint(people.master, sprint.id, story.key, { now: clock.now() }));
    await givenActiveSprintWith(people, [story.key], sprint.id);
    await rules.moveWorkItem(people.dev, story.key, "in_progress", clock.now());
    await rules.moveWorkItem(people.dev, story.key, "in_review", clock.now());
    return { epic, story };
  }

  it("is not Done without Stories", async () => {
    const people = await givenProject();
    const epic = await given("create the Epic", rules.createEpic(people.owner, people.project.id, { title: "Accounts", description: "" }, clock.now()));

    expect(await epicOf(people, epic.key)).toMatchObject({ storiesDone: 0, done: false, stories: [] });
  });

  it("counts its Done Stories and becomes Done when all of them are", async () => {
    const people = await givenProject();
    const { epic, story } = await givenEpicWithStory(people);
    const second = await given(
      "create the second Story",
      rules.createStory(people.owner, people.project.id, { title: "Sign out", description: "", acceptanceCriteria: [], epicKey: epic.key }, clock.now()),
    );

    expect(await epicOf(people, epic.key)).toMatchObject({ storiesDone: 0, done: false });
    await accept(people.owner, story.key);
    expect(await epicOf(people, epic.key)).toMatchObject({ storiesDone: 1, done: false });

    await db.workItem.updateMany({ where: { number: Number(second.key.split("-")[1]) }, data: { archivedAt: clock.now() } });
    expect(await epicOf(people, epic.key)).toMatchObject({ storiesDone: 1, done: true });
  });

  it("stops being Done when a new Story joins it", async () => {
    const people = await givenProject();
    const { epic, story } = await givenEpicWithStory(people);
    await accept(people.owner, story.key);
    expect(await epicOf(people, epic.key)).toMatchObject({ storiesDone: 1, done: true });

    await given(
      "create a new Story",
      rules.createStory(people.owner, people.project.id, { title: "Sign out", description: "", acceptanceCriteria: [], epicKey: epic.key }, clock.now()),
    );

    expect(await epicOf(people, epic.key)).toMatchObject({ storiesDone: 1, done: false });
  });
});

describe("reading the Story", () => {
  it("shows the acceptance on the Story afterwards", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);
    await accept(people.owner, story.key);

    expect(await rules.showWorkItem(people.dev, story.key)).toMatchObject({
      ok: true,
      value: { status: "done", acceptance: { acceptedBy: { name: "Olga Owner" }, acceptedAt: clock.now().toISOString() } },
    });
  });
});

describe("the Product Owner's list of items waiting in In Review", () => {
  const waiting = async (actor: People["owner"]) => {
    const listed = await rules.listAwaitingAcceptance(actor);
    if (!listed.ok) throw new Error(listed.refusal);
    return listed.value.items.map((item) => item.key);
  };

  it("shows a Story and a Bug in In Review, and drops each one once it is decided", async () => {
    const people = await givenProject();
    const { sprint, story } = await givenStoryInReview(people);
    const bug = await givenReadyBug(people);
    await given("plan the Bug", rules.addToSprint(people.master, sprint.id, bug.key, { now: clock.now(), assigneeId: people.dev.id, timeline }));
    await rules.moveWorkItem(people.dev, bug.key, "in_progress", clock.now());
    await rules.moveWorkItem(people.dev, bug.key, "in_review", clock.now());

    expect(await rules.listAwaitingAcceptance(people.owner)).toMatchObject({
      ok: true,
      value: {
        items: [
          { key: story.key, title: "Reset my password", type: "story", project: { key: "NAK" }, sprint: { id: sprint.id, name: "Sprint 1" }, assignee: { id: people.dev.id } },
          { key: bug.key, type: "bug" },
        ],
      },
    });
    await accept(people.owner, story.key);
    await sendBack(people.owner, bug.key);
    expect(await waiting(people.owner)).toEqual([]);
  });

  it("leaves out items that are in another Status", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const inProgress = await givenStoryInSprint(people, sprint.id, "Still in progress");
    await givenActiveSprintWith(people, [inProgress.key], sprint.id);
    await rules.moveWorkItem(people.dev, inProgress.key, "in_progress", clock.now());

    expect(await waiting(people.owner)).toEqual([]);
  });

  it("is empty for everyone who is not the Product Owner of the Project, even with an item in In Review", async () => {
    const people = await givenProject();
    await givenStoryInReview(people);

    expect(await waiting(people.master)).toEqual([]);
    expect(await waiting(people.dev)).toEqual([]);
    expect(await waiting(people.admin)).toEqual([]);
    expect(await waiting(people.outsider)).toEqual([]);
  });
});
