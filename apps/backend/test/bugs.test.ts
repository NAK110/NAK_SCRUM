import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { BugContent } from "@nak/shared";
import { createClock, db, resetDatabase, rules } from "./helpers";
import { givenProject, type People } from "./fixtures";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const bugContent: BugContent = {
  title: "Login button does nothing",
  description: "Clicking Sign in on Safari has no effect.",
  stepsToReproduce: "1. Open the app in Safari\n2. Click Sign in",
};

type Person = People["owner"];

async function givenBug(reporter: Person, people: People, overrides: Partial<BugContent> = {}) {
  const created = await rules.createBug(reporter, people.project.id, { ...bugContent, ...overrides }, clock.now());
  if (!created.ok) throw new Error(`could not report the Bug: ${created.refusal}`);
  return created.value;
}

describe("reporting a Bug", () => {
  it("lets every member of the Project report one with steps to reproduce", async () => {
    const people = await givenProject();

    const byDev = await rules.createBug(people.dev, people.project.id, bugContent, clock.now());
    const byOwner = await rules.createBug(people.owner, people.project.id, bugContent, clock.now());
    const byMaster = await rules.createBug(people.master, people.project.id, bugContent, clock.now());

    expect(byDev).toEqual({
      ok: true,
      value: expect.objectContaining({ type: "bug", key: "NAK-1", version: 1, canEdit: true, priority: null, ...bugContent }),
    });
    expect([byOwner, byMaster].map((result) => result.ok && result.value.key)).toEqual(["NAK-2", "NAK-3"]);
  });

  it("refuses an outsider, an Administrator outside the Project, and an unknown Project", async () => {
    const people = await givenProject();
    const report = (actor: Person, projectId = people.project.id) => rules.createBug(actor, projectId, bugContent, clock.now());

    expect(await report(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await report(people.admin)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await report(people.dev, 9999)).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("puts each Bug at the bottom of the Backlog as it is reported", async () => {
    const people = await givenProject();
    const story = (title: string) =>
      rules.createStory(people.owner, people.project.id, { title, description: "", acceptanceCriteria: [] }, clock.now());
    await story("First Story");
    await givenBug(people.dev, people);
    await story("Second Story");
    await givenBug(people.tester, people, { title: "Another Bug" });

    const backlog = await rules.showBacklog(people.dev, people.project.id);

    expect(backlog).toMatchObject({
      ok: true,
      value: {
        canReportBug: true,
        items: [
          { key: "NAK-1", type: "story" },
          { key: "NAK-2", type: "bug", title: "Login button does nothing" },
          { key: "NAK-3", type: "story" },
          { key: "NAK-4", type: "bug", title: "Another Bug" },
        ],
      },
    });
  });

  it("lets an Administrator outside the Project read the Backlog without reporting a Bug", async () => {
    const people = await givenProject();

    const backlog = await rules.showBacklog(people.admin, people.project.id);

    expect(backlog).toMatchObject({ ok: true, value: { canWrite: false, canReportBug: false } });
  });

  it("has no Epic", async () => {
    const people = await givenProject();
    const bug = await givenBug(people.dev, people);

    expect(Object.keys(bug)).not.toContain("epic");
    expect(Object.keys(bug)).not.toContain("acceptanceCriteria");
  });
});

describe("a Bug's Priority", () => {
  it("is set by the Product Owner and the Scrum Master when they report the Bug", async () => {
    const people = await givenProject();

    const byOwner = await givenBug(people.owner, people, { priority: "critical" });
    const byMaster = await givenBug(people.master, people, { priority: "low" });

    expect([byOwner.priority, byMaster.priority]).toEqual(["critical", "low"]);
    expect(byOwner).toMatchObject({ canSetPriority: true });
  });

  it("can't be set by a Team Member who reports the Bug", async () => {
    const people = await givenProject();

    const created = await rules.createBug(people.dev, people.project.id, { ...bugContent, priority: "high" }, clock.now());
    const withoutIt = await rules.createBug(people.dev, people.project.id, { ...bugContent, priority: null }, clock.now());

    expect(created).toEqual({ ok: false, refusal: "NotProductOwnerOrScrumMaster" });
    expect(withoutIt).toMatchObject({ ok: true, value: { priority: null, canSetPriority: false } });
  });

  it("is changed later only by the Product Owner and the Scrum Master", async () => {
    const people = await givenProject();
    const bug = await givenBug(people.dev, people);
    const setBy = (actor: Person, priority: BugContent["priority"], version: number) =>
      rules.editBug(actor, bug.key, { ...bugContent, priority, version }, clock.now());

    const byOwner = await setBy(people.owner, "high", 1);
    const byMaster = await setBy(people.master, "medium", 2);
    const byReporter = await setBy(people.dev, "critical", 3);

    expect(byOwner).toMatchObject({ ok: true, value: { priority: "high", version: 2 } });
    expect(byMaster).toMatchObject({ ok: true, value: { priority: "medium", version: 3 } });
    expect(byReporter).toEqual({ ok: false, refusal: "NotProductOwnerOrScrumMaster" });
  });

  it("stays when the reporter edits something else", async () => {
    const people = await givenProject();
    const bug = await givenBug(people.owner, people, { priority: "high" });
    const asReporter = await givenBug(people.dev, people);
    await rules.editBug(people.master, asReporter.key, { ...bugContent, priority: "low", version: 1 }, clock.now());

    const sameValue = await rules.editBug(people.dev, asReporter.key, { ...bugContent, title: "Renamed", priority: "low", version: 2 }, clock.now());
    const omitted = await rules.editBug(people.owner, bug.key, { ...bugContent, title: "Renamed", version: 1 }, clock.now());

    expect(sameValue).toMatchObject({ ok: true, value: { title: "Renamed", priority: "low" } });
    expect(omitted).toMatchObject({ ok: true, value: { title: "Renamed", priority: "high" } });
  });

  it("has no Priority on a Story", async () => {
    const people = await givenProject();
    const story = await rules.createStory(people.owner, people.project.id, { title: "S", description: "", acceptanceCriteria: [] }, clock.now());

    expect(story.ok && Object.keys(story.value)).not.toContain("priority");
    await expect(db.workItem.update({ where: { id: 1 }, data: { priority: "high" } })).rejects.toThrow();
  });
});

describe("editing a Bug", () => {
  it("lets its reporter, the Product Owner, and the Scrum Master change it", async () => {
    const people = await givenProject();
    const bug = await givenBug(people.dev, people);
    const edit = (actor: Person, title: string, version: number) =>
      rules.editBug(actor, bug.key, { ...bugContent, title, version }, clock.now());

    const byReporter = await edit(people.dev, "By the reporter", 1);
    const byOwner = await edit(people.owner, "By the owner", 2);
    const byMaster = await edit(people.master, "By the master", 3);

    expect([byReporter, byOwner, byMaster].map((result) => result.ok && result.value.title)).toEqual([
      "By the reporter",
      "By the owner",
      "By the master",
    ]);
  });

  it("refuses another Team Member, an outsider, and an Administrator outside the Project", async () => {
    const people = await givenProject();
    const bug = await givenBug(people.dev, people);
    const edit = (actor: Person) => rules.editBug(actor, bug.key, { ...bugContent, title: "Changed", version: 1 }, clock.now());

    expect(await edit(people.tester)).toEqual({ ok: false, refusal: "NotBugReporterProductOwnerOrScrumMaster" });
    expect(await edit(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await edit(people.admin)).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("shows a Team Member whether they can edit it", async () => {
    const people = await givenProject();
    const bug = await givenBug(people.dev, people);

    const asReporter = await rules.showWorkItem(people.dev, bug.key);
    const asOther = await rules.showWorkItem(people.tester, bug.key);
    const asOwner = await rules.showWorkItem(people.owner, bug.key);

    expect(asReporter).toMatchObject({ ok: true, value: { canEdit: true, canSetPriority: false } });
    expect(asOther).toMatchObject({ ok: true, value: { canEdit: false, canSetPriority: false } });
    expect(asOwner).toMatchObject({ ok: true, value: { canEdit: true, canSetPriority: true, ...bugContent } });
  });

  it("refuses an outdated version and a key that is not a Bug or does not exist", async () => {
    const people = await givenProject();
    const bug = await givenBug(people.dev, people);
    const story = await rules.createStory(people.owner, people.project.id, { title: "S", description: "", acceptanceCriteria: [] }, clock.now());
    if (!story.ok) throw new Error("setup failed");

    const outdated = await rules.editBug(people.dev, bug.key, { ...bugContent, version: 5 }, clock.now());
    const notABug = await rules.editBug(people.owner, story.value.key, { ...bugContent, version: 1 }, clock.now());
    const missing = await rules.editBug(people.owner, "NAK-99", { ...bugContent, version: 1 }, clock.now());

    expect(outdated).toEqual({ ok: false, refusal: "OutdatedVersion" });
    expect(notABug).toEqual({ ok: false, refusal: "NotFound" });
    expect(missing).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("a Bug's history", () => {
  it("starts with the report and lists each change with its person and its old and new values", async () => {
    const people = await givenProject();
    const bug = await givenBug(people.dev, people);
    clock.advanceDays(1);

    const edited = await rules.editBug(
      people.owner,
      bug.key,
      { title: "Sign in does nothing", description: bugContent.description, stepsToReproduce: "Click Sign in", priority: "critical", version: 1 },
      clock.now(),
    );

    const at = clock.now().toISOString();
    const actor = { id: people.owner.id, name: "Olga Owner" };
    expect(bug.history).toEqual([
      expect.objectContaining({ kind: "created", actor: { id: people.dev.id, name: "Dev Member" }, oldValue: null, newValue: {
        title: bugContent.title,
        description: bugContent.description,
        stepsToReproduce: bugContent.stepsToReproduce,
      } }),
    ]);
    expect(edited.ok && edited.value.history.slice(1)).toEqual([
      { id: expect.any(Number), kind: "title_changed", actor, occurredAt: at, oldValue: bugContent.title, newValue: "Sign in does nothing" },
      { id: expect.any(Number), kind: "steps_to_reproduce_changed", actor, occurredAt: at, oldValue: bugContent.stepsToReproduce, newValue: "Click Sign in" },
      { id: expect.any(Number), kind: "priority_changed", actor, occurredAt: at, oldValue: null, newValue: "critical" },
    ]);
  });

  it("records a Priority given when the Bug is reported", async () => {
    const people = await givenProject();

    const bug = await givenBug(people.owner, people, { priority: "high" });

    expect(bug.history.map((entry) => [entry.kind, entry.newValue])).toEqual([
      ["created", expect.objectContaining({ title: bugContent.title })],
      ["priority_changed", "high"],
    ]);
  });
});
