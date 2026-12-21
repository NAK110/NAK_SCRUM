import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenReadyStory, givenStoryInSprint, givenTask, type People } from "./fixtures";
import { createRepositories } from "../src/repositories";
import { createNotifier, dailyOnceKey } from "../src/services/notifier";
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

async function givenStoryInProgress(people: People) {
  const sprint = await givenPlannedSprint(people);
  const story = await givenStoryInSprint(people, sprint.id, "Reset my password");
  await givenActiveSprintWith(people, [story.key], sprint.id);
  await given("start the Story", rules.moveWorkItem(people.dev, story.key, "in_progress", clock.now()));
  return { sprint, story };
}

async function givenStoryInReview(people: People) {
  const given_ = await givenStoryInProgress(people);
  await given("move the Story to In Review", rules.moveWorkItem(people.dev, given_.story.key, "in_review", clock.now()));
  return given_;
}

const shownTo = async (person: { id: number; name: string; email: string; isAdministrator: boolean }) =>
  given("list notifications", rules.listNotifications(person));

const kindsOf = async (person: People["dev"]) => (await shownTo(person)).notifications.map((notification) => notification.kind);

describe("the notification list", () => {
  it("is empty for a person nothing has happened to", async () => {
    const people = await givenProject();

    expect(await rules.listNotifications(people.dev)).toEqual({ ok: true, value: { unreadCount: 0, notifications: [] } });
  });

  it("tells the Assignee who assigned the item and opens it by key, newest first", async () => {
    const people = await givenProject();
    const first = await givenReadyStory(people, "Reset my password");
    const second = await givenReadyStory(people, "Change my email");
    await rules.addToSprint(people.master, (await givenPlannedSprint(people)).id, first.key, { now: clock.now() });

    await given("assign", rules.assignWorkItem(people.master, first.key, people.dev.id, clock.now()));
    await given("assign", rules.assignWorkItem(people.master, second.key, people.dev.id, clock.now()));

    expect(await shownTo(people.dev)).toMatchObject({
      unreadCount: 2,
      notifications: [
        { kind: "assigned", actor: { id: people.master.id, name: "Sam Master" }, workItem: { key: second.key, title: "Change my email" }, read: false, createdAt: clock.now().toISOString() },
        { kind: "assigned", actor: { id: people.master.id }, workItem: { key: first.key, title: "Reset my password" }, read: false },
      ],
    });
  });

  it("does not notify anyone when assigning the same person again, or when a refusal stops the action", async () => {
    const people = await givenProject();
    const story = await givenReadyStory(people);
    await given("assign", rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now()));
    await given("assign again", rules.assignWorkItem(people.master, story.key, people.dev.id, clock.now()));
    expect(await rules.assignWorkItem(people.dev, story.key, people.tester.id, clock.now())).toEqual({ ok: false, refusal: "NotScrumMaster" });

    expect(await kindsOf(people.dev)).toEqual(["assigned"]);
    expect(await kindsOf(people.tester)).toEqual([]);
  });

  it("notifies the Assignee when the Scrum Master adds the item to the active Sprint with an Assignee", async () => {
    const people = await givenProject();
    const { sprint } = await givenStoryInProgress(people);
    const late = await givenReadyStory(people, "Late addition");

    await given("add to the Sprint", rules.addToSprint(people.master, sprint.id, late.key, { assigneeId: people.tester.id, timeline, now: clock.now() }));

    expect(await shownTo(people.tester)).toMatchObject({ notifications: [{ kind: "assigned", workItem: { key: late.key } }] });
  });
});

describe("marking notifications as read", () => {
  async function givenTwoUnread(people: People) {
    const first = await givenReadyStory(people, "Reset my password");
    const second = await givenReadyStory(people, "Change my email");
    await given("assign", rules.assignWorkItem(people.master, first.key, people.dev.id, clock.now()));
    await given("assign", rules.assignWorkItem(people.master, second.key, people.dev.id, clock.now()));
    const [newest, oldest] = (await shownTo(people.dev)).notifications;
    if (!newest || !oldest) throw new Error("expected two notifications");
    return [newest, oldest] as const;
  }

  it("marks one notification and lowers the unread count by one", async () => {
    const people = await givenProject();
    const [newest, oldest] = await givenTwoUnread(people);

    const marked = await rules.markNotificationRead(people.dev, oldest.id, clock.now());

    expect(marked).toMatchObject({ ok: true, value: { unreadCount: 1 } });
    expect((await shownTo(people.dev)).notifications.map(({ id, read }) => ({ id, read }))).toEqual([
      { id: newest.id, read: false },
      { id: oldest.id, read: true },
    ]);
  });

  it("marks every notification at once", async () => {
    const people = await givenProject();
    await givenTwoUnread(people);

    const marked = await rules.markAllNotificationsRead(people.dev, clock.now());

    expect(marked).toMatchObject({ ok: true, value: { unreadCount: 0 } });
    expect((await shownTo(people.dev)).notifications.every((notification) => notification.read)).toBe(true);
  });

  it("marking one again changes nothing and still succeeds", async () => {
    const people = await givenProject();
    const [newest] = await givenTwoUnread(people);
    await rules.markNotificationRead(people.dev, newest.id, clock.now());
    clock.advanceDays(1);

    expect(await rules.markNotificationRead(people.dev, newest.id, clock.now())).toMatchObject({ ok: true, value: { unreadCount: 1 } });
    expect((await db.notification.findUniqueOrThrow({ where: { id: newest.id } })).readAt).toEqual(new Date("2026-03-02T01:00:00.000Z"));
  });

  it("lets only the recipient read or mark a notification", async () => {
    const people = await givenProject();
    const [newest] = await givenTwoUnread(people);

    expect(await rules.markNotificationRead(people.tester, newest.id, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
    expect(await rules.markNotificationRead(people.dev, 999999, clock.now())).toEqual({ ok: false, refusal: "NotFound" });
    await rules.markAllNotificationsRead(people.tester, clock.now());

    expect(await shownTo(people.tester)).toMatchObject({ unreadCount: 0, notifications: [] });
    expect(await shownTo(people.dev)).toMatchObject({ unreadCount: 2 });
  });
});

describe("a Story or Bug reaching In Review", () => {
  it("notifies the Product Owner, and not the person who moved it", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    expect(await shownTo(people.owner)).toMatchObject({
      unreadCount: 1,
      notifications: [{ kind: "in_review", actor: { id: people.dev.id }, workItem: { key: story.key } }],
    });
    expect(await kindsOf(people.dev)).toEqual(["assigned"]);
  });

  it("does not notify the Product Owner about a Task, an earlier move, or a refused move", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenStoryInSprint(people, sprint.id, "Reset my password");
    const task = await givenTask(people, story.key);
    await givenActiveSprintWith(people, [story.key, task.key], sprint.id);
    await rules.moveWorkItem(people.dev, story.key, "in_progress", clock.now());
    expect(await rules.moveWorkItem(people.dev, story.key, "in_review", clock.now())).toMatchObject({ ok: false, refusal: "StoryHasOpenTasks" });
    await rules.moveWorkItem(people.dev, task.key, "in_progress", clock.now());
    await rules.moveWorkItem(people.dev, task.key, "done", clock.now());

    expect(await kindsOf(people.owner)).toEqual([]);

    await rules.moveWorkItem(people.dev, story.key, "in_review", clock.now());
    expect(await kindsOf(people.owner)).toEqual(["in_review"]);
  });

  it("notifies the Product Owner when the Scrum Master moves it, and not the Scrum Master", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);

    await rules.moveWorkItem(people.master, story.key, "in_review", clock.now());

    expect(await kindsOf(people.owner)).toEqual(["in_review"]);
    expect(await kindsOf(people.master)).toEqual([]);
  });
});

describe("accepting or sending back", () => {
  it("notifies the Assignee that the item was accepted", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    await given("accept", rules.acceptWorkItem(people.owner, story.key, clock.now()));

    expect((await shownTo(people.dev)).notifications[0]).toMatchObject({ kind: "accepted", actor: { id: people.owner.id }, workItem: { key: story.key } });
    expect(await kindsOf(people.owner)).toEqual(["in_review"]);
  });

  it("notifies the Assignee that the item was sent back", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    await given("send back", rules.sendBackWorkItem(people.owner, story.key, { body: "The link must expire", mentionIds: [] }, clock.now()));

    expect((await shownTo(people.dev)).notifications[0]).toMatchObject({ kind: "sent_back", actor: { id: people.owner.id }, workItem: { key: story.key } });
  });

  it("notifies no one when the decision is refused", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    expect(await rules.sendBackWorkItem(people.owner, story.key, { body: "  ", mentionIds: [] }, clock.now())).toMatchObject({ ok: false });
    expect(await rules.acceptWorkItem(people.dev, story.key, clock.now())).toMatchObject({ ok: false });

    expect(await kindsOf(people.dev)).toEqual(["assigned"]);
  });
});

describe("an item becoming Blocked", () => {
  it("notifies the Scrum Master when the Assignee blocks it, with the actor and item", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);

    await given("block", rules.markBlocked(people.dev, story.key, "Waiting for the server", clock.now()));

    expect(await shownTo(people.master)).toMatchObject({
      unreadCount: 1,
      notifications: [{ kind: "blocked", actor: { id: people.dev.id }, workItem: { key: story.key } }],
    });
  });

  it("does not notify the Scrum Master about their own mark, or when the mark is refused or removed", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);

    await given("block", rules.markBlocked(people.master, story.key, "Waiting for the server", clock.now()));
    expect(await rules.markBlocked(people.dev, story.key, "Again", clock.now())).toMatchObject({ ok: false, refusal: "ItemAlreadyBlocked" });
    await given("unblock", rules.removeBlocked(people.dev, story.key, clock.now()));

    expect(await kindsOf(people.master)).toEqual([]);
  });
});

describe("editing a Story in a Sprint", () => {
  const edit = async (people: People, key: string, changes: { description?: string; acceptanceCriteria?: string[]; title?: string }) => {
    const shown = await given("show the Story", rules.showWorkItem(people.owner, key));
    if (shown.type !== "story") throw new Error(`${key} is not a Story`);
    return rules.editStory(
      people.owner,
      key,
      {
        title: changes.title ?? shown.title,
        description: changes.description ?? shown.description,
        acceptanceCriteria: changes.acceptanceCriteria ?? shown.acceptanceCriteria,
        version: shown.version,
      },
      clock.now(),
    );
  };

  it("notifies the Assignee when the description changes and the Scrum Master that an active Story was edited", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);

    await given("edit", edit(people, story.key, { description: "As a user, I reset by email" }));

    expect((await shownTo(people.dev)).notifications[0]).toMatchObject({ kind: "story_content_changed", actor: { id: people.owner.id }, workItem: { key: story.key } });
    expect((await shownTo(people.master)).notifications[0]).toMatchObject({ kind: "story_edited", actor: { id: people.owner.id }, workItem: { key: story.key } });
  });

  it("notifies the Assignee when the acceptance criteria change", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);

    await given("edit", edit(people, story.key, { acceptanceCriteria: ["A link arrives", "The link expires"] }));

    expect((await kindsOf(people.dev))[0]).toBe("story_content_changed");
  });

  it("sends the Assignee one notification for an edit that changes both, and none for a title-only edit", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);

    await given("rename", edit(people, story.key, { title: "Reset my password by email" }));
    expect(await kindsOf(people.dev)).toEqual(["assigned"]);
    expect(await kindsOf(people.master)).toEqual(["story_edited"]);

    await given("edit both", edit(people, story.key, { description: "New text", acceptanceCriteria: ["New criterion"] }));
    expect(await kindsOf(people.dev)).toEqual(["story_content_changed", "assigned"]);
  });

  it("does not notify anyone when nothing changed, and does not tell the Scrum Master about a Story outside the active Sprint", async () => {
    const people = await givenProject();
    const backlog = await givenReadyStory(people, "Not planned yet");
    const { story } = await givenStoryInProgress(people);

    await given("save unchanged", edit(people, story.key, {}));
    await given("edit the Backlog Story", edit(people, backlog.key, { description: "Changed" }));

    expect(await kindsOf(people.master)).toEqual([]);
    expect(await kindsOf(people.dev)).toEqual(["assigned"]);
  });

  it("does not notify the Scrum Master about their own edit", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);
    const shown = await given("show", rules.showWorkItem(people.master, story.key));
    if (shown.type !== "story") throw new Error("not a Story");

    await given(
      "edit as the Scrum Master",
      rules.editStory(people.master, story.key, { title: shown.title, description: "Changed by Sam", acceptanceCriteria: ["A link arrives"], version: shown.version }, clock.now()),
    );

    expect(await kindsOf(people.master)).toEqual([]);
    expect(await kindsOf(people.dev)).toEqual(["story_content_changed", "assigned"]);
  });
});

describe("mentions in a comment", () => {
  const comment = (author: People["dev"], key: string, mentionIds: number[], body = "Please look at this") =>
    given("comment", rules.addComment(author, key, { body, mentionIds }, clock.now()));

  it("notifies each mentioned person once, and not the author", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);

    await comment(people.dev, story.key, [people.owner.id, people.tester.id, people.dev.id, people.owner.id]);

    expect(await shownTo(people.owner)).toMatchObject({ notifications: [{ kind: "mentioned", actor: { id: people.dev.id }, workItem: { key: story.key } }] });
    expect(await kindsOf(people.tester)).toEqual(["mentioned"]);
    expect(await kindsOf(people.dev)).toEqual(["assigned"]);
    expect(await kindsOf(people.master)).toEqual([]);
  });

  it("notifies no one for a comment that mentions no one, or that is refused", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);

    await comment(people.dev, story.key, []);
    expect(await rules.addComment(people.dev, story.key, { body: "Hi", mentionIds: [people.outsider.id] }, clock.now())).toEqual({ ok: false, refusal: "MentionNotProjectMember" });

    expect(await kindsOf(people.tester)).toEqual([]);
    expect(await kindsOf(people.outsider)).toEqual([]);
  });

  it("notifies only the people newly mentioned when the author edits the comment", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);
    const written = await comment(people.dev, story.key, [people.owner.id]);

    await given("edit", rules.editComment(people.dev, written.id, { body: "Edited", mentionIds: [people.owner.id, people.tester.id] }, clock.now()));

    expect(await kindsOf(people.owner)).toEqual(["mentioned"]);
    expect(await kindsOf(people.tester)).toEqual(["mentioned"]);
  });

  it("notifies a person mentioned in the comment that sends an item back", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInReview(people);

    await given("send back", rules.sendBackWorkItem(people.owner, story.key, { body: "Ask Tess", mentionIds: [people.tester.id] }, clock.now()));

    expect(await kindsOf(people.tester)).toEqual(["mentioned"]);
  });
});

describe("reminders created without an actor", () => {
  const { notify } = createNotifier(createRepositories(db));

  it("creates a reminder for its recipient and skips a repeat with the same once key", async () => {
    const people = await givenProject();
    const { story } = await givenStoryInProgress(people);
    const workItem = await db.workItem.findFirstOrThrow({ where: { number: Number(story.key.split("-")[1]) } });
    const today = "2026-03-05";
    const draft = { recipientId: people.dev.id, kind: "overdue" as const, workItemId: workItem.id, onceKey: dailyOnceKey("overdue", people.dev.id, workItem.id, today) };

    await db.$transaction((tx) => notify(tx, null, [draft], clock.now()));
    await db.$transaction((tx) => notify(tx, null, [draft], clock.now()));

    expect(await shownTo(people.dev)).toMatchObject({
      notifications: [{ kind: "overdue", actor: null, workItem: { key: story.key }, read: false }, { kind: "assigned" }],
    });
    expect((await shownTo(people.dev)).notifications).toHaveLength(2);

    await db.$transaction((tx) => notify(tx, null, [{ ...draft, onceKey: dailyOnceKey("overdue", people.dev.id, workItem.id, "2026-03-06") }], clock.now()));
    expect((await shownTo(people.dev)).notifications).toHaveLength(3);
  });

  it("names the Sprint for a reminder about the Sprint", async () => {
    const people = await givenProject();
    const { sprint } = await givenStoryInProgress(people);

    await db.$transaction((tx) => notify(tx, null, [{ recipientId: people.master.id, kind: "sprint_past_end", sprintId: sprint.id }], clock.now()));

    expect((await shownTo(people.master)).notifications[0]).toMatchObject({
      kind: "sprint_past_end",
      workItem: null,
      sprint: { id: sprint.id, name: "Sprint 1", projectId: people.project.id },
    });
  });
});
