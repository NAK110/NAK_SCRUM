import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClock, db, givenAdministrator, givenMember, resetDatabase, rules } from "./helpers";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

async function givenProject() {
  const admin = await givenAdministrator();
  const owner = await givenMember(admin, "olga@nak.test", "Olga Owner");
  const master = await givenMember(admin, "sam@nak.test", "Sam Master");
  const dev = await givenMember(admin, "dev@nak.test", "Dev Member");
  const outsider = await givenMember(admin, "out@nak.test", "Out Sider");
  const created = await rules.createProject(admin, {
    name: "Nak",
    key: "NAK",
    productOwnerId: owner.id,
    scrumMasterId: master.id,
  });
  if (!created.ok) throw new Error(`could not create the Project: ${created.refusal}`);
  await rules.addTeamMember(master, created.value.id, dev.id);
  return { admin, owner, master, dev, outsider, project: created.value };
}

type People = Awaited<ReturnType<typeof givenProject>>;

const storyContent = { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] };
const taskContent = { title: "Write the reset email", description: "Plain text first." };

async function givenStory(people: People) {
  const created = await rules.createStory(people.owner, people.project.id, storyContent, clock.now());
  if (!created.ok) throw new Error(`could not create the Story: ${created.refusal}`);
  return created.value;
}

async function givenTask(people: People, storyKey: string) {
  const created = await rules.createTask(people.master, storyKey, taskContent, clock.now());
  if (!created.ok) throw new Error(`could not create the Task: ${created.refusal}`);
  return created.value;
}

const setStatus = (people: People, number: number, status: "to_do" | "in_progress" | "in_review" | "done") =>
  db.workItem.update({ where: { projectId_number: { projectId: people.project.id, number } }, data: { status } });

async function givenItemOfType(people: People, type: "bug" | "epic") {
  const number = (await db.workItem.count()) + 1;
  await db.project.update({ where: { id: people.project.id }, data: { nextItemNumber: number + 1 } });
  await db.workItem.create({
    data: {
      projectId: people.project.id,
      number,
      type,
      title: `A ${type}`,
      createdById: people.owner.id,
      backlogRank: type === "bug" ? "0000000099" : null,
    },
  });
  return `NAK-${number}`;
}

describe("splitting a Story into Tasks", () => {
  it("lets the Scrum Master add a Task that has its own key and no Story Points", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const created = await rules.createTask(people.master, story.key, taskContent, clock.now());

    expect(created).toEqual({
      ok: true,
      value: expect.objectContaining({
        type: "task",
        key: "NAK-2",
        status: "to_do",
        version: 1,
        canEdit: true,
        story: { key: "NAK-1", title: storyContent.title },
        ...taskContent,
      }),
    });
    expect(created.ok && created.value).not.toHaveProperty("storyPoints");
  });

  it("lets a Team Member add a Task", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const created = await rules.createTask(people.dev, story.key, taskContent, clock.now());

    expect(created).toMatchObject({ ok: true, value: { key: "NAK-2", canEdit: true } });
  });

  it("refuses the Product Owner", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const created = await rules.createTask(people.owner, story.key, taskContent, clock.now());

    expect(created).toEqual({ ok: false, refusal: "NotScrumMasterOrTeamMember" });
  });

  it("refuses a person outside the Project, even an Administrator", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const byOutsider = await rules.createTask(people.outsider, story.key, taskContent, clock.now());
    const byAdministrator = await rules.createTask(people.admin, story.key, taskContent, clock.now());

    expect(byOutsider).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(byAdministrator).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("answers not found for a Story that does not exist", async () => {
    const people = await givenProject();

    const created = await rules.createTask(people.master, "NAK-9", taskContent, clock.now());

    expect(created).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("refuses a Bug, an Epic, and a Task as the parent", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);
    const bugKey = await givenItemOfType(people, "bug");
    const epicKey = await givenItemOfType(people, "epic");

    const results = await Promise.all(
      [bugKey, epicKey, task.key].map((key) => rules.createTask(people.master, key, taskContent, clock.now())),
    );

    expect(results).toEqual(Array(3).fill({ ok: false, refusal: "OnlyStoriesHaveTasks" }));
  });

  it("refuses a Story that is In Review or Done, and accepts one that is To Do or In Progress", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const attempt = () => rules.createTask(people.master, story.key, taskContent, clock.now());

    await setStatus(people, 1, "in_progress");
    const whileInProgress = await attempt();
    await setStatus(people, 1, "in_review");
    const whileInReview = await attempt();
    await setStatus(people, 1, "done");
    const whenDone = await attempt();

    expect(whileInProgress.ok).toBe(true);
    expect(whileInReview).toEqual({ ok: false, refusal: "StoryNotOpenForTasks" });
    expect(whenDone).toEqual({ ok: false, refusal: "StoryNotOpenForTasks" });
  });

  it("numbers Tasks and Stories from the same counter, even when created at once", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const created = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        rules.createTask(people.master, story.key, { ...taskContent, title: `Task ${index}` }, clock.now()),
      ),
    );

    const keys = created.map((result) => (result.ok ? result.value.key : result.refusal)).sort();
    expect(keys).toEqual(Array.from({ length: 6 }, (_, index) => `NAK-${index + 2}`).sort());
  });
});

describe("Tasks under a Story", () => {
  it("are listed on the Story's page in the order they were added", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    await givenTask(people, story.key);
    await rules.createTask(people.dev, story.key, { title: "Second", description: "" }, clock.now());

    const shown = await rules.showWorkItem(people.dev, story.key);

    expect(shown).toMatchObject({
      ok: true,
      value: {
        type: "story",
        tasks: [
          { key: "NAK-2", title: taskContent.title, status: "to_do" },
          { key: "NAK-3", title: "Second", status: "to_do" },
        ],
      },
    });
  });

  it("are not rows in the Backlog", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    await givenTask(people, story.key);

    const backlog = await rules.showBacklog(people.master, people.project.id);

    expect(backlog).toEqual({
      ok: true,
      value: {
        canWrite: true,
        canReportBug: true,
        canRank: false,
        items: [expect.objectContaining({ key: "NAK-1", title: storyContent.title, type: "story" })],
        epics: [],
      },
    });
  });

  it("show who may add one: the Scrum Master and Team Members, while the Story is open", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const canAddTask = async (person: typeof people.owner) => {
      const shown = await rules.showWorkItem(person, story.key);
      return shown.ok && shown.value.type === "story" && shown.value.canAddTask;
    };

    const open = [await canAddTask(people.master), await canAddTask(people.dev), await canAddTask(people.owner)];
    await setStatus(people, 1, "in_review");
    const inReview = await canAddTask(people.master);

    expect(open).toEqual([true, true, false]);
    expect(inReview).toBe(false);
  });
});

describe("opening a Task by its key", () => {
  it("shows the Task with its Story to any member of the Project", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);

    const asOwner = await rules.showWorkItem(people.owner, task.key);
    const asDev = await rules.showWorkItem(people.dev, task.key);

    expect(asOwner).toMatchObject({ ok: true, value: { type: "task", key: task.key, canEdit: false, story: { key: story.key } } });
    expect(asDev).toMatchObject({ ok: true, value: { type: "task", canEdit: true } });
  });

  it("is refused to an outsider", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);

    const shown = await rules.showWorkItem(people.outsider, task.key);

    expect(shown).toEqual({ ok: false, refusal: "NotProjectMember" });
  });
});

describe("editing a Task", () => {
  it("lets the Scrum Master and a Team Member change the title and the description", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);

    const byMaster = await rules.editTask(people.master, task.key, { title: "Write the email", description: task.description, version: 1 }, clock.now());
    const byDev = await rules.editTask(people.dev, task.key, { title: "Write the email", description: "HTML too.", version: 2 }, clock.now());

    expect(byMaster).toMatchObject({ ok: true, value: { title: "Write the email", version: 2 } });
    expect(byDev).toMatchObject({ ok: true, value: { description: "HTML too.", version: 3 } });
  });

  it("refuses the Product Owner, an outsider, and an Administrator who is not a member", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);
    const edit = { title: "Changed", description: "", version: 1 };

    const byOwner = await rules.editTask(people.owner, task.key, edit, clock.now());
    const byOutsider = await rules.editTask(people.outsider, task.key, edit, clock.now());
    const byAdministrator = await rules.editTask(people.admin, task.key, edit, clock.now());

    expect(byOwner).toEqual({ ok: false, refusal: "NotScrumMasterOrTeamMember" });
    expect(byOutsider).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(byAdministrator).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("answers not found for a key that is not a Task", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const missing = await rules.editTask(people.master, "NAK-9", { title: "x", description: "", version: 1 }, clock.now());
    const aStory = await rules.editTask(people.master, story.key, { title: "x", description: "", version: 1 }, clock.now());

    expect([missing, aStory]).toEqual(Array(2).fill({ ok: false, refusal: "NotFound" }));
  });

  it("refuses the save of an outdated version", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);

    await rules.editTask(people.master, task.key, { title: "Mine", description: "", version: 1 }, clock.now());
    const second = await rules.editTask(people.dev, task.key, { title: "Theirs", description: "", version: 1 }, clock.now());

    expect(second).toEqual({ ok: false, refusal: "OutdatedVersion" });
  });

  it("does nothing when nothing changed", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);

    const edited = await rules.editTask(people.master, task.key, { ...taskContent, version: 1 }, clock.now());

    expect(edited).toMatchObject({ ok: true, value: { version: 1 } });
    expect(edited.ok && edited.value.history).toHaveLength(1);
  });

  it("can't be done through the Story route", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);

    const edited = await rules.editStory(people.master, task.key, { ...storyContent, version: 1 }, clock.now());

    expect(edited).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("a Task's history", () => {
  it("starts with its creation and then lists each change with its person and old and new values", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const task = await givenTask(people, story.key);
    clock.advanceDays(1);

    const edited = await rules.editTask(
      people.dev,
      task.key,
      { title: "Write the email", description: taskContent.description, version: 1 },
      clock.now(),
    );

    expect(task.history).toEqual([
      {
        id: expect.any(Number),
        kind: "created",
        actor: { id: people.master.id, name: "Sam Master" },
        occurredAt: expect.any(String),
        oldValue: null,
        newValue: taskContent,
      },
    ]);
    expect(edited.ok && edited.value.history.slice(1)).toEqual([
      {
        id: expect.any(Number),
        kind: "title_changed",
        actor: { id: people.dev.id, name: "Dev Member" },
        occurredAt: clock.now().toISOString(),
        oldValue: taskContent.title,
        newValue: "Write the email",
      },
    ]);
  });
});

describe("what the database refuses on its own", () => {
  it("rejects a Task without a Story and a Story with a parent", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const row = { projectId: people.project.id, createdById: people.owner.id, title: "x" };

    const orphan = db.workItem.create({ data: { ...row, number: 50, type: "task" } });
    const parented = db.workItem.create({ data: { ...row, number: 51, type: "story", storyId: 1 } });

    await expect(orphan).rejects.toThrow();
    await expect(parented).rejects.toThrow();
    expect(story.key).toBe("NAK-1");
  });
});
