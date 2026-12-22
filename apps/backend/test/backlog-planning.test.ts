import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createClock, db, resetDatabase, rules } from "./helpers";
import { givenProject, storyContent, type People } from "./fixtures";

const clock = createClock();

beforeEach(resetDatabase);
afterAll(() => db.$disconnect());

const readyBug = { title: "Sign in does nothing", description: "On Safari.", stepsToReproduce: "Click Sign in" };

async function givenStory(people: People, overrides: Partial<typeof storyContent & { epicKey: string | null }> = {}, points?: 1 | 2 | 3 | 5 | 8 | 13) {
  const created = await rules.createStory(people.owner, people.project.id, { ...storyContent, ...overrides }, clock.now());
  if (!created.ok) throw new Error(`could not create the Story: ${created.refusal}`);
  if (points) await rules.setStoryPoints(people.master, created.value.key, points, clock.now());
  return created.value;
}

async function givenBug(people: People, overrides: Partial<typeof readyBug> = {}, points?: 1 | 2 | 3 | 5 | 8 | 13) {
  const created = await rules.createBug(people.dev, people.project.id, { ...readyBug, ...overrides }, clock.now());
  if (!created.ok) throw new Error(`could not create the Bug: ${created.refusal}`);
  if (points) await rules.setStoryPoints(people.master, created.value.key, points, clock.now());
  return created.value;
}

async function givenEpic(people: People) {
  const created = await rules.createEpic(people.owner, people.project.id, { title: "Account recovery", description: "" }, clock.now());
  if (!created.ok) throw new Error(`could not create the Epic: ${created.refusal}`);
  return created.value;
}

describe("when an item is Ready", () => {
  it("makes a Story Ready with a description, an acceptance criterion, and Story Points", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const before = await rules.showWorkItem(people.dev, story.key);
    await rules.setStoryPoints(people.master, story.key, 3, clock.now());
    const after = await rules.showWorkItem(people.dev, story.key);

    expect(before).toMatchObject({ value: { missing: ["story_points"] } });
    expect(after).toMatchObject({ value: { missing: [] } });
  });

  it("names every piece a Story lacks", async () => {
    const people = await givenProject();
    const bare = await givenStory(people, { description: "  ", acceptanceCriteria: [] });
    const noCriteria = await givenStory(people, { acceptanceCriteria: [] }, 2);
    const noDescription = await givenStory(people, { description: "" }, 2);

    const missing = async (key: string) => {
      const shown = await rules.showWorkItem(people.dev, key);
      return shown.ok && "missing" in shown.value ? shown.value.missing : null;
    };

    expect(await missing(bare.key)).toEqual(["description", "acceptance_criteria", "story_points"]);
    expect(await missing(noCriteria.key)).toEqual(["acceptance_criteria"]);
    expect(await missing(noDescription.key)).toEqual(["description"]);
  });

  it("makes a Bug Ready with steps to reproduce and Story Points, and does not ask for acceptance criteria", async () => {
    const people = await givenProject();
    const noSteps = await givenBug(people, { stepsToReproduce: " " });
    const ready = await givenBug(people, {}, 5);

    const withoutSteps = await rules.showWorkItem(people.dev, noSteps.key);
    const complete = await rules.showWorkItem(people.dev, ready.key);

    expect(withoutSteps).toMatchObject({ value: { missing: ["steps_to_reproduce", "story_points"] } });
    expect(complete).toMatchObject({ value: { missing: [] } });
  });

  it("shows each Backlog item's Story Points, Epic, and what it lacks", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    await givenStory(people, { epicKey: epic.key }, 8);
    await givenBug(people, { stepsToReproduce: "" });

    const backlog = await rules.showBacklog(people.dev, people.project.id);

    expect(backlog).toMatchObject({
      ok: true,
      value: {
        items: [
          { key: "NAK-2", type: "story", storyPoints: 8, epicKey: "NAK-1", ready: true, missing: [] },
          { key: "NAK-3", type: "bug", storyPoints: null, epicKey: null, ready: false, missing: ["steps_to_reproduce", "story_points"] },
        ],
      },
    });
  });
});

describe("an Epic's Story Points", () => {
  it("adds up the Story Points of its Stories and counts an unestimated Story as zero", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    await givenStory(people, { epicKey: epic.key }, 5);
    await givenStory(people, { epicKey: epic.key }, 3);
    await givenStory(people, { epicKey: epic.key });
    await givenStory(people, {}, 13);

    const shown = await rules.showWorkItem(people.dev, epic.key);

    expect(shown).toMatchObject({ ok: true, value: { type: "epic", storyPoints: 8 } });
  });

  it("is zero for an Epic with no Stories", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);

    expect(epic).toMatchObject({ storyPoints: 0 });
  });
});

async function order(people: People, viewer: People["owner"] = people.dev) {
  const backlog = await rules.showBacklog(viewer, people.project.id);
  if (!backlog.ok) throw new Error(`could not read the Backlog: ${backlog.refusal}`);
  return backlog.value.items.map((item) => item.key);
}

async function givenFiveItems(people: People) {
  await givenStory(people, { title: "One" });
  await givenStory(people, { title: "Two" });
  await givenBug(people, { title: "Three" });
  await givenStory(people, { title: "Four" });
  await givenBug(people, { title: "Five" });
}

describe("ranking the Backlog", () => {
  it("moves an item to the top, to the bottom, and between two others", async () => {
    const people = await givenProject();
    await givenFiveItems(people);
    const move = (key: string, afterKey: string | null) => rules.rankBacklogItem(people.owner, key, afterKey);

    expect(await move("NAK-5", null)).toEqual({ ok: true, value: {} });
    expect(await order(people)).toEqual(["NAK-5", "NAK-1", "NAK-2", "NAK-3", "NAK-4"]);

    await move("NAK-5", "NAK-4");
    expect(await order(people)).toEqual(["NAK-1", "NAK-2", "NAK-3", "NAK-4", "NAK-5"]);

    await move("NAK-1", "NAK-3");
    expect(await order(people)).toEqual(["NAK-2", "NAK-3", "NAK-1", "NAK-4", "NAK-5"]);

    await move("NAK-4", "NAK-4");
    await move("NAK-2", "NAK-2");
    expect(await order(people)).toEqual(["NAK-2", "NAK-3", "NAK-1", "NAK-4", "NAK-5"]);
  });

  it("shows everyone the same order", async () => {
    const people = await givenProject();
    await givenFiveItems(people);

    await rules.rankBacklogItem(people.owner, "NAK-4", null);

    const seen = [people.owner, people.master, people.dev, people.tester, people.admin];
    for (const viewer of seen) expect(await order(people, viewer)).toEqual(["NAK-4", "NAK-1", "NAK-2", "NAK-3", "NAK-5"]);
  });

  it("puts a new item at the bottom even after the Backlog was ranked", async () => {
    const people = await givenProject();
    await givenFiveItems(people);
    await rules.rankBacklogItem(people.owner, "NAK-5", null);
    await rules.rankBacklogItem(people.owner, "NAK-1", "NAK-5");

    await givenStory(people, { title: "Six" });
    await givenBug(people, { title: "Seven" });

    expect(await order(people)).toEqual(["NAK-5", "NAK-1", "NAK-2", "NAK-3", "NAK-4", "NAK-6", "NAK-7"]);
  });

  it("refuses everyone but the Product Owner", async () => {
    const people = await givenProject();
    await givenFiveItems(people);
    const rank = (actor: People["owner"]) => rules.rankBacklogItem(actor, "NAK-5", null);

    expect(await rank(people.master)).toEqual({ ok: false, refusal: "NotProductOwner" });
    expect(await rank(people.dev)).toEqual({ ok: false, refusal: "NotProductOwner" });
    expect(await rank(people.outsider)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await rank(people.admin)).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(await order(people)).toEqual(["NAK-1", "NAK-2", "NAK-3", "NAK-4", "NAK-5"]);
  });

  it("refuses a key that is not a Story or Bug of the Backlog, and a position after one that is not", async () => {
    const people = await givenProject();
    await givenFiveItems(people);
    const epic = await givenEpic(people);
    const task = await rules.createTask(people.dev, "NAK-1", { title: "T", description: "" }, clock.now());
    const other = await rules.createProject(people.admin, {
      name: "Other",
      key: "OTH",
      productOwnerId: people.owner.id,
      scrumMasterId: people.master.id,
    });
    if (!task.ok || !other.ok) throw new Error("setup failed");
    const foreign = await rules.createStory(people.owner, other.value.id, storyContent, clock.now());
    if (!foreign.ok) throw new Error("setup failed");
    const notFound = { ok: false, refusal: "NotFound" };

    expect(await rules.rankBacklogItem(people.owner, epic.key, null)).toEqual(notFound);
    expect(await rules.rankBacklogItem(people.owner, task.value.key, null)).toEqual(notFound);
    expect(await rules.rankBacklogItem(people.owner, "NAK-99", null)).toEqual(notFound);
    expect(await rules.rankBacklogItem(people.owner, "NAK-1", epic.key)).toEqual(notFound);
    expect(await rules.rankBacklogItem(people.owner, "NAK-1", "NAK-99")).toEqual(notFound);
    expect(await rules.rankBacklogItem(people.owner, "NAK-1", foreign.value.key)).toEqual(notFound);
    expect(await order(people)).toEqual(["NAK-1", "NAK-2", "NAK-3", "NAK-4", "NAK-5"]);
  });
});

describe("filtering the Backlog", () => {
  async function givenMixedBacklog(people: People) {
    const accounts = await givenEpic(people);
    const billing = await rules.createEpic(people.owner, people.project.id, { title: "Billing", description: "" }, clock.now());
    if (!billing.ok) throw new Error("setup failed");
    await givenStory(people, { epicKey: accounts.key }, 5);
    await givenStory(people, { epicKey: accounts.key });
    await givenStory(people, { epicKey: billing.value.key }, 2);
    await givenStory(people, {}, 3);
    await givenBug(people, {}, 1);
    await givenBug(people, { stepsToReproduce: "" });
    return { accounts: accounts.key, billing: billing.value.key };
  }

  const keysOf = async (people: People, filter: Parameters<typeof rules.showBacklog>[2]) => {
    const backlog = await rules.showBacklog(people.dev, people.project.id, filter);
    if (!backlog.ok) throw new Error(`could not read the Backlog: ${backlog.refusal}`);
    return backlog.value.items.map((item) => item.key);
  };

  it("keeps every item without a filter, in ranked order", async () => {
    const people = await givenProject();
    await givenMixedBacklog(people);

    expect(await keysOf(people, {})).toEqual(["NAK-3", "NAK-4", "NAK-5", "NAK-6", "NAK-7", "NAK-8"]);
  });

  it("filters by type", async () => {
    const people = await givenProject();
    await givenMixedBacklog(people);

    expect(await keysOf(people, { type: "bug" })).toEqual(["NAK-7", "NAK-8"]);
    expect(await keysOf(people, { type: "story" })).toEqual(["NAK-3", "NAK-4", "NAK-5", "NAK-6"]);
  });

  it("filters by Epic, and an Epic without Stories matches nothing", async () => {
    const people = await givenProject();
    const epics = await givenMixedBacklog(people);
    const empty = await rules.createEpic(people.owner, people.project.id, { title: "Empty", description: "" }, clock.now());
    if (!empty.ok) throw new Error("setup failed");

    expect(await keysOf(people, { epic: epics.accounts })).toEqual(["NAK-3", "NAK-4"]);
    expect(await keysOf(people, { epic: epics.billing.toLowerCase() })).toEqual(["NAK-5"]);
    expect(await keysOf(people, { epic: empty.value.key })).toEqual([]);
    expect(await keysOf(people, { epic: "NAK-99" })).toEqual([]);
  });

  it("filters by Ready and by not Ready", async () => {
    const people = await givenProject();
    await givenMixedBacklog(people);

    expect(await keysOf(people, { ready: true })).toEqual(["NAK-3", "NAK-5", "NAK-6", "NAK-7"]);
    expect(await keysOf(people, { ready: false })).toEqual(["NAK-4", "NAK-8"]);
  });

  it("combines the filters and still lists every Epic", async () => {
    const people = await givenProject();
    const epics = await givenMixedBacklog(people);

    const filtered = await rules.showBacklog(people.dev, people.project.id, { type: "story", epic: epics.accounts, ready: true });

    expect(filtered).toMatchObject({
      ok: true,
      value: { items: [{ key: "NAK-3" }], epics: [{ key: "NAK-1" }, { key: "NAK-2" }] },
    });
  });
});

describe("searching the Backlog", () => {
  async function givenSearchableBacklog(people: People) {
    const accounts = await givenEpic(people);
    await givenStory(people, { title: "Reset my Password", epicKey: accounts.key }, 5);
    await givenStory(people, { title: "Change my email", description: "Then ask for the password" });
    await givenBug(people, { title: "Password field loses focus" });
    return accounts.key;
  }

  const found = async (people: People, filter: Parameters<typeof rules.showBacklog>[2]) => {
    const backlog = await rules.showBacklog(people.dev, people.project.id, filter);
    if (!backlog.ok) throw new Error(`could not read the Backlog: ${backlog.refusal}`);
    return backlog.value.items.map((item) => item.key);
  };

  it("matches any part of a title, ignoring case, and not the description", async () => {
    const people = await givenProject();
    await givenSearchableBacklog(people);

    expect(await found(people, { search: "PASSW" })).toEqual(["NAK-2", "NAK-4"]);
    expect(await found(people, { search: "my e" })).toEqual(["NAK-3"]);
    expect(await found(people, { search: "nothing like this" })).toEqual([]);
  });

  it("matches any part of a key, ignoring case", async () => {
    const people = await givenProject();
    await givenSearchableBacklog(people);

    expect(await found(people, { search: "nak-3" })).toEqual(["NAK-3"]);
    expect(await found(people, { search: "K-4" })).toEqual(["NAK-4"]);
  });

  it("combines with the other filters and still lists every Epic", async () => {
    const people = await givenProject();
    const epic = await givenSearchableBacklog(people);

    expect(await found(people, { search: "password", type: "bug" })).toEqual(["NAK-4"]);
    expect(await found(people, { search: "password", epic })).toEqual(["NAK-2"]);
    expect(await found(people, { search: "password", ready: false })).toEqual(["NAK-4"]);
    const none = await rules.showBacklog(people.dev, people.project.id, { search: "zzz" });
    expect(none).toMatchObject({ ok: true, value: { items: [], epics: [{ key: epic }] } });
  });
});

describe("who may rank", () => {
  it("tells only the Product Owner that the Backlog can be ranked", async () => {
    const people = await givenProject();
    const canRank = async (viewer: People["owner"]) => {
      const backlog = await rules.showBacklog(viewer, people.project.id);
      return backlog.ok && backlog.value.canRank;
    };

    expect(await canRank(people.owner)).toBe(true);
    expect(await canRank(people.master)).toBe(false);
    expect(await canRank(people.dev)).toBe(false);
    expect(await canRank(people.admin)).toBe(false);
  });
});

describe("an Archived item", () => {
  it("refuses Story Points and ranking, and is not a position in the Backlog", async () => {
    const people = await givenProject();
    await givenFiveItems(people);
    await rules.archiveWorkItem(people.owner, "NAK-2", clock.now());

    expect(await rules.setStoryPoints(people.master, "NAK-2", 5, clock.now())).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(await rules.rankBacklogItem(people.owner, "NAK-2", null)).toEqual({ ok: false, refusal: "ItemArchived" });
    expect(await rules.rankBacklogItem(people.owner, "NAK-4", "NAK-2")).toEqual({ ok: false, refusal: "NotFound" });
    expect(await rules.rankBacklogItem(people.owner, "NAK-4", null)).toEqual({ ok: true, value: {} });
    expect(await order(people)).toEqual(["NAK-4", "NAK-1", "NAK-3", "NAK-5"]);
  });

  it("is left out of an Epic's Story Points", async () => {
    const people = await givenProject();
    const epic = await givenEpic(people);
    await givenStory(people, { epicKey: epic.key }, 5);
    const archived = await givenStory(people, { epicKey: epic.key }, 8);
    await rules.archiveWorkItem(people.owner, archived.key, clock.now());

    const shown = await rules.showWorkItem(people.dev, epic.key);

    expect(shown).toMatchObject({ ok: true, value: { storyPoints: 5 } });
  });
});
