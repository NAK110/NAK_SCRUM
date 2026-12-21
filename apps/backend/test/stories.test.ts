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

const content = {
  title: "Reset my password",
  description: "As a user I want to reset my password so that I can get back in.",
  acceptanceCriteria: ["A reset link arrives by email", "The link works once"],
};

async function givenStory(
  people: Awaited<ReturnType<typeof givenProject>>,
  overrides: Partial<typeof content> = {},
) {
  const created = await rules.createStory(people.owner, people.project.id, { ...content, ...overrides }, clock.now());
  if (!created.ok) throw new Error(`could not create the Story: ${created.refusal}`);
  return created.value;
}

describe("creating a Story", () => {
  it("lets the Product Owner write a Story with a title, a description, and acceptance criteria", async () => {
    const people = await givenProject();

    const created = await rules.createStory(people.owner, people.project.id, content, clock.now());

    expect(created).toEqual({
      ok: true,
      value: expect.objectContaining({ key: "NAK-1", version: 1, canEdit: true, ...content }),
    });
  });

  it("lets the Scrum Master write a Story too", async () => {
    const people = await givenProject();

    const created = await rules.createStory(people.master, people.project.id, content, clock.now());

    expect(created).toEqual({ ok: true, value: expect.objectContaining({ key: "NAK-1", canEdit: true }) });
  });

  it("refuses a Team Member", async () => {
    const people = await givenProject();

    const created = await rules.createStory(people.dev, people.project.id, content, clock.now());

    expect(created).toEqual({ ok: false, refusal: "NotProductOwnerOrScrumMaster" });
  });

  it("refuses a person outside the Project, even an Administrator", async () => {
    const people = await givenProject();

    const byOutsider = await rules.createStory(people.outsider, people.project.id, content, clock.now());
    const byAdministrator = await rules.createStory(people.admin, people.project.id, content, clock.now());

    expect(byOutsider).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(byAdministrator).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("refuses a Project that does not exist", async () => {
    const people = await givenProject();

    const created = await rules.createStory(people.owner, 9999, content, clock.now());

    expect(created).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("Story keys", () => {
  it("count up within a Project, separately from other Projects", async () => {
    const people = await givenProject();
    const other = await rules.createProject(people.admin, {
      name: "Other",
      key: "OTH",
      productOwnerId: people.owner.id,
      scrumMasterId: people.master.id,
    });
    if (!other.ok) throw new Error("setup failed");

    const first = await givenStory(people);
    const second = await givenStory(people, { title: "Second" });
    const inOther = await rules.createStory(people.owner, other.value.id, content, clock.now());

    expect([first.key, second.key]).toEqual(["NAK-1", "NAK-2"]);
    expect(inOther).toEqual({ ok: true, value: expect.objectContaining({ key: "OTH-1" }) });
  });

  it("stay unique when several Stories are created at once", async () => {
    const people = await givenProject();

    const created = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        rules.createStory(people.owner, people.project.id, { ...content, title: `Story ${index}` }, clock.now()),
      ),
    );

    const keys = created.map((result) => (result.ok ? result.value.key : result.refusal)).sort();
    expect(keys).toEqual(Array.from({ length: 8 }, (_, index) => `NAK-${index + 1}`).sort());
  });

  it("are not reused after a creation fails", async () => {
    const people = await givenProject();
    await rules.createStory(people.dev, people.project.id, content, clock.now());

    const created = await givenStory(people);

    expect(created.key).toBe("NAK-1");
  });
});

describe("the Backlog", () => {
  it("puts each new Story at the bottom", async () => {
    const people = await givenProject();
    await givenStory(people, { title: "First" });
    await givenStory(people, { title: "Second" });
    await givenStory(people, { title: "Third" });

    const backlog = await rules.showBacklog(people.dev, people.project.id);

    expect(backlog).toEqual({
      ok: true,
      value: {
        canWrite: false,
        canReportBug: true,
        canRank: false,
        items: [
          expect.objectContaining({ key: "NAK-1", title: "First", type: "story" }),
          expect.objectContaining({ key: "NAK-2", title: "Second", type: "story" }),
          expect.objectContaining({ key: "NAK-3", title: "Third", type: "story" }),
        ],
        epics: [],
      },
    });
  });

  it("keeps the order past ten Stories", async () => {
    const people = await givenProject();
    for (let index = 1; index <= 12; index++) await givenStory(people, { title: `Story ${index}` });

    const backlog = await rules.showBacklog(people.owner, people.project.id);

    expect(backlog.ok && backlog.value.items.map((item) => item.key)).toEqual(
      Array.from({ length: 12 }, (_, index) => `NAK-${index + 1}`),
    );
  });

  it("can be read by an Administrator and by the people who write Stories, but not by outsiders", async () => {
    const people = await givenProject();

    const asOwner = await rules.showBacklog(people.owner, people.project.id);
    const asAdministrator = await rules.showBacklog(people.admin, people.project.id);
    const asOutsider = await rules.showBacklog(people.outsider, people.project.id);

    expect(asOwner).toMatchObject({ ok: true, value: { canWrite: true } });
    expect(asAdministrator).toMatchObject({ ok: true, value: { canWrite: false } });
    expect(asOutsider).toEqual({ ok: false, refusal: "NotProjectMember" });
  });
});

describe("opening a Story by its key", () => {
  it("shows the Story with its history to a Project member", async () => {
    const people = await givenProject();
    await givenStory(people);

    const shown = await rules.showWorkItem(people.dev, "NAK-1");

    expect(shown).toEqual({
      ok: true,
      value: expect.objectContaining({ key: "NAK-1", canEdit: false, ...content }),
    });
  });

  it("lets an Administrator read it but not edit it", async () => {
    const people = await givenProject();
    await givenStory(people);

    const shown = await rules.showWorkItem(people.admin, "NAK-1");

    expect(shown).toEqual({ ok: true, value: expect.objectContaining({ canEdit: false }) });
  });

  it("refuses an outsider", async () => {
    const people = await givenProject();
    await givenStory(people);

    const shown = await rules.showWorkItem(people.outsider, "NAK-1");

    expect(shown).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("answers not found for a key that no Story has, or that is not a key", async () => {
    const people = await givenProject();
    await givenStory(people);

    const missing = await rules.showWorkItem(people.owner, "NAK-2");
    const otherProject = await rules.showWorkItem(people.owner, "ZZZ-1");
    const malformed = await rules.showWorkItem(people.owner, "nak-one");

    expect([missing, otherProject, malformed]).toEqual(Array(3).fill({ ok: false, refusal: "NotFound" }));
  });
});

describe("editing a Story", () => {
  it("lets the Product Owner and the Scrum Master change the title and the description", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const byOwner = await rules.editStory(
      people.owner,
      story.key,
      { ...content, title: "Reset a forgotten password", version: story.version },
      clock.now(),
    );
    const byMaster = await rules.editStory(
      people.master,
      story.key,
      { ...content, title: "Reset a forgotten password", description: "New text", version: 2 },
      clock.now(),
    );

    expect(byOwner).toMatchObject({ ok: true, value: { title: "Reset a forgotten password", version: 2 } });
    expect(byMaster).toMatchObject({ ok: true, value: { description: "New text", version: 3 } });
  });

  it("refuses a Team Member and an outsider", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    const edit = { ...content, title: "Changed", version: story.version };

    const byDev = await rules.editStory(people.dev, story.key, edit, clock.now());
    const byOutsider = await rules.editStory(people.outsider, story.key, edit, clock.now());
    const byAdministrator = await rules.editStory(people.admin, story.key, edit, clock.now());

    expect(byDev).toEqual({ ok: false, refusal: "NotProductOwnerOrScrumMaster" });
    expect(byOutsider).toEqual({ ok: false, refusal: "NotProjectMember" });
    expect(byAdministrator).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("answers not found for a key that no Story has", async () => {
    const people = await givenProject();

    const edited = await rules.editStory(people.owner, "NAK-9", { ...content, version: 1 }, clock.now());

    expect(edited).toEqual({ ok: false, refusal: "NotFound" });
  });

  it("adds, edits, reorders, and removes acceptance criteria", async () => {
    const people = await givenProject();
    const story = await givenStory(people, { acceptanceCriteria: ["one", "two", "three"] });
    const criteriaAfter = async (acceptanceCriteria: string[], version: number) => {
      const edited = await rules.editStory(people.owner, story.key, { ...content, acceptanceCriteria, version }, clock.now());
      return edited.ok ? edited.value.acceptanceCriteria : edited.refusal;
    };

    expect(await criteriaAfter(["one", "two", "three", "four"], 1)).toEqual(["one", "two", "three", "four"]);
    expect(await criteriaAfter(["one", "2 (edited)", "three", "four"], 2)).toEqual(["one", "2 (edited)", "three", "four"]);
    expect(await criteriaAfter(["four", "three", "one", "2 (edited)"], 3)).toEqual(["four", "three", "one", "2 (edited)"]);
    expect(await criteriaAfter(["three"], 4)).toEqual(["three"]);
    expect(await criteriaAfter([], 5)).toEqual([]);
  });

  it("does nothing when nothing changed", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const edited = await rules.editStory(people.owner, story.key, { ...content, version: 1 }, clock.now());

    expect(edited).toMatchObject({ ok: true, value: { version: 1 } });
    expect(edited.ok && edited.value.history).toHaveLength(1);
  });
});

describe("a Story's history", () => {
  it("starts with the creation by the person who wrote the Story", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    expect(story.history).toEqual([
      {
        id: expect.any(Number),
        kind: "created",
        actor: { id: people.owner.id, name: "Olga Owner" },
        occurredAt: clock.now().toISOString(),
        oldValue: null,
        newValue: content,
      },
    ]);
  });

  it("lists each change with its time, its person, and the old and new values", async () => {
    const people = await givenProject();
    const story = await givenStory(people);
    clock.advanceDays(1);

    const edited = await rules.editStory(
      people.master,
      story.key,
      {
        title: "Reset a forgotten password",
        description: content.description,
        acceptanceCriteria: ["The link works once"],
        version: 1,
      },
      clock.now(),
    );

    expect(edited.ok && edited.value.history.slice(1)).toEqual([
      {
        id: expect.any(Number),
        kind: "title_changed",
        actor: { id: people.master.id, name: "Sam Master" },
        occurredAt: clock.now().toISOString(),
        oldValue: content.title,
        newValue: "Reset a forgotten password",
      },
      {
        id: expect.any(Number),
        kind: "acceptance_criteria_changed",
        actor: { id: people.master.id, name: "Sam Master" },
        occurredAt: clock.now().toISOString(),
        oldValue: content.acceptanceCriteria,
        newValue: ["The link works once"],
      },
    ]);
  });

  it("can't be edited or deleted, even straight in the database", async () => {
    const people = await givenProject();
    await givenStory(people);

    const update = db.historyEvent.updateMany({ data: { newValue: "forged" } });
    const removal = db.historyEvent.deleteMany();

    await expect(update).rejects.toThrow(/cannot be changed or removed/);
    await expect(removal).rejects.toThrow(/cannot be changed or removed/);
    expect(await db.historyEvent.count()).toBe(1);
  });
});

describe("two people editing the same Story", () => {
  it("refuses the second save of an outdated version", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const first = await rules.editStory(people.owner, story.key, { ...content, title: "Mine", version: 1 }, clock.now());
    const second = await rules.editStory(people.master, story.key, { ...content, title: "Theirs", version: 1 }, clock.now());
    const newer = await rules.showWorkItem(people.master, story.key);

    expect(first.ok).toBe(true);
    expect(second).toEqual({ ok: false, refusal: "OutdatedVersion" });
    expect(newer).toMatchObject({ ok: true, value: { title: "Mine", version: 2 } });
  });

  it("lets only one of two saves made at the same moment through", async () => {
    const people = await givenProject();
    const story = await givenStory(people);

    const results = await Promise.all([
      rules.editStory(people.owner, story.key, { ...content, title: "Mine", version: 1 }, clock.now()),
      rules.editStory(people.master, story.key, { ...content, title: "Theirs", version: 1 }, clock.now()),
    ]);

    const outcomes = results.map((result) => (result.ok ? "saved" : result.refusal)).sort();
    expect(outcomes).toEqual(["OutdatedVersion", "saved"]);
    const history = await db.historyEvent.findMany({ where: { kind: "title_changed" } });
    expect(history).toHaveLength(1);
  });
});
