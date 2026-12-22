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
  const story = await rules.createStory(
    owner,
    created.value.id,
    { title: "Reset my password", description: "", acceptanceCriteria: [] },
    clock.now(),
  );
  if (!story.ok) throw new Error(`could not create the Story: ${story.refusal}`);
  return { admin, owner, master, dev, outsider, project: created.value, key: story.value.key };
}

async function givenComment(
  people: Awaited<ReturnType<typeof givenProject>>,
  author: { id: number },
  body: string,
  mentionIds: number[] = [],
) {
  const added = await rules.addComment(author, people.key, { body, mentionIds }, clock.now());
  if (!added.ok) throw new Error(`could not add the comment: ${added.refusal}`);
  return added.value;
}

describe("commenting on a Work Item", () => {
  it("lets a member comment on a Task", async () => {
    const people = await givenProject();
    const task = await rules.createTask(people.master, people.key, { title: "Write the email", description: "" }, clock.now());
    if (!task.ok) throw new Error(`could not create the Task: ${task.refusal}`);

    const added = await rules.addComment(people.dev, task.value.key, { body: "On it", mentionIds: [] }, clock.now());
    const shown = await rules.showComments(people.dev, task.value.key);

    expect(added.ok).toBe(true);
    expect(shown.ok && shown.value.comments.map((comment) => comment.body)).toEqual(["On it"]);
  });

  it("lets the Product Owner, the Scrum Master, and a Team Member each comment", async () => {
    const people = await givenProject();

    for (const author of [people.owner, people.master, people.dev]) {
      const added = await rules.addComment(author, people.key, { body: "Looks good", mentionIds: [] }, clock.now());
      expect(added.ok).toBe(true);
    }

    const shown = await rules.showComments(people.dev, people.key);
    expect(shown.ok && shown.value.comments.map((comment) => comment.author.name)).toEqual([
      "Olga Owner",
      "Sam Master",
      "Dev Member",
    ]);
  });

  it("shows each comment with its text, its author, and the time it was written, oldest first", async () => {
    const people = await givenProject();
    await rules.addComment(people.dev, people.key, { body: "First", mentionIds: [] }, new Date("2026-03-02T01:00:00.000Z"));
    await rules.addComment(people.owner, people.key, { body: "Second", mentionIds: [] }, new Date("2026-03-02T02:30:00.000Z"));

    const shown = await rules.showComments(people.dev, people.key);

    expect(shown.ok && shown.value.comments).toMatchObject([
      { body: "First", author: { id: people.dev.id, name: "Dev Member" }, createdAt: "2026-03-02T01:00:00.000Z", editedAt: null },
      { body: "Second", author: { id: people.owner.id, name: "Olga Owner" }, createdAt: "2026-03-02T02:30:00.000Z", editedAt: null },
    ]);
  });

  it("offers no edit to an author who left the Project and can still read it as an Administrator", async () => {
    const people = await givenProject();
    await rules.addTeamMember(people.master, people.project.id, people.admin.id);
    await givenComment(people, people.admin, "On it");
    await rules.removeTeamMember(people.master, people.project.id, people.admin.id, clock.now());

    const shown = await rules.showComments(people.admin, people.key);

    expect(shown.ok && shown.value.comments).toMatchObject([{ body: "On it", canEdit: false }]);
  });

  it("stores the text as written, so HTML in it is kept for the screen to show as plain text", async () => {
    const people = await givenProject();
    const body = '<img src=x onerror="alert(1)"> <b>bold</b>';

    await givenComment(people, people.dev, body);

    const shown = await rules.showComments(people.dev, people.key);
    expect(shown.ok && shown.value.comments[0]?.body).toBe(body);
  });

  it("refuses an empty comment and a person outside the Project, even an Administrator", async () => {
    const people = await givenProject();

    expect(await rules.addComment(people.dev, people.key, { body: "   ", mentionIds: [] }, clock.now())).toEqual({
      ok: false,
      refusal: "InvalidComment",
    });
    expect(await rules.addComment(people.outsider, people.key, { body: "Hi", mentionIds: [] }, clock.now())).toEqual({
      ok: false,
      refusal: "NotProjectMember",
    });
    expect(await rules.addComment(people.admin, people.key, { body: "Hi", mentionIds: [] }, clock.now())).toEqual({
      ok: false,
      refusal: "NotProjectMember",
    });
  });

  it("answers not found for a key that no Work Item has", async () => {
    const people = await givenProject();

    expect(await rules.addComment(people.dev, "NAK-99", { body: "Hi", mentionIds: [] }, clock.now())).toEqual({
      ok: false,
      refusal: "NotFound",
    });
    expect(await rules.showComments(people.dev, "nonsense")).toEqual({ ok: false, refusal: "NotFound" });
  });
});

describe("reading comments", () => {
  it("lets an Administrator read them but not write, and refuses an outsider", async () => {
    const people = await givenProject();
    await givenComment(people, people.dev, "Hello");

    const asAdmin = await rules.showComments(people.admin, people.key);
    const asOutsider = await rules.showComments(people.outsider, people.key);

    expect(asAdmin.ok && asAdmin.value).toMatchObject({ canComment: false, comments: [{ body: "Hello" }] });
    expect(asOutsider).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("tells a member they can comment", async () => {
    const people = await givenProject();

    const shown = await rules.showComments(people.dev, people.key);

    expect(shown.ok && shown.value.canComment).toBe(true);
  });
});

describe("editing a comment", () => {
  it("lets the author change the text and marks the comment as edited", async () => {
    const people = await givenProject();
    const comment = await givenComment(people, people.dev, "Typo here");
    const later = new Date("2026-03-03T04:00:00.000Z");

    const edited = await rules.editComment(people.dev, comment.id, { body: "Fixed", mentionIds: [] }, later);

    expect(edited.ok && edited.value).toMatchObject({
      id: comment.id,
      body: "Fixed",
      createdAt: comment.createdAt,
      editedAt: "2026-03-03T04:00:00.000Z",
    });
    const shown = await rules.showComments(people.owner, people.key);
    expect(shown.ok && shown.value.comments[0]).toMatchObject({ body: "Fixed", editedAt: "2026-03-03T04:00:00.000Z" });
  });

  it("refuses everyone but the author, even the Scrum Master and an Administrator", async () => {
    const people = await givenProject();
    const comment = await givenComment(people, people.dev, "Mine");

    for (const person of [people.owner, people.master, people.admin, people.outsider]) {
      const edited = await rules.editComment(person, comment.id, { body: "Not yours", mentionIds: [] }, clock.now());
      expect(edited).toEqual({ ok: false, refusal: "NotCommentAuthor" });
    }

    const shown = await rules.showComments(people.dev, people.key);
    expect(shown.ok && shown.value.comments[0]).toMatchObject({ body: "Mine", editedAt: null });
  });

  it("refuses an author who is no longer in the Project", async () => {
    const people = await givenProject();
    const comment = await givenComment(people, people.dev, "Before I left");
    await rules.removeTeamMember(people.master, people.project.id, people.dev.id, clock.now());

    const edited = await rules.editComment(people.dev, comment.id, { body: "After", mentionIds: [] }, clock.now());

    expect(edited).toEqual({ ok: false, refusal: "NotProjectMember" });
  });

  it("refuses an empty text and a comment that does not exist", async () => {
    const people = await givenProject();
    const comment = await givenComment(people, people.dev, "Mine");

    expect(await rules.editComment(people.dev, comment.id, { body: " ", mentionIds: [] }, clock.now())).toEqual({
      ok: false,
      refusal: "InvalidComment",
    });
    expect(await rules.editComment(people.dev, 9999, { body: "Hi", mentionIds: [] }, clock.now())).toEqual({
      ok: false,
      refusal: "NotFound",
    });
  });
});

describe("mentioning people", () => {
  it("suggests the active members of the Project, and nobody else", async () => {
    const people = await givenProject();
    const leaver = await givenMember(people.admin, "leaver@nak.test", "Lee Leaver");
    const gone = await givenMember(people.admin, "gone@nak.test", "Gus Gone");
    await rules.addTeamMember(people.master, people.project.id, leaver.id);
    await rules.addTeamMember(people.master, people.project.id, gone.id);
    await rules.removeTeamMember(people.master, people.project.id, leaver.id, clock.now());
    await rules.deactivatePerson(people.admin, gone.id, clock.now());

    const shown = await rules.showComments(people.dev, people.key);

    expect(shown.ok && shown.value.mentionable).toEqual([
      { id: people.owner.id, name: "Olga Owner" },
      { id: people.master.id, name: "Sam Master" },
      { id: people.dev.id, name: "Dev Member" },
    ]);
  });

  it("stores the mentioned people with the comment", async () => {
    const people = await givenProject();

    await givenComment(people, people.dev, "@Olga Owner please look", [people.owner.id, people.owner.id]);

    const shown = await rules.showComments(people.master, people.key);
    expect(shown.ok && shown.value.comments[0]?.mentions).toEqual([{ id: people.owner.id, name: "Olga Owner" }]);
  });

  it("refuses a mention of someone who is not an active member of the Project", async () => {
    const people = await givenProject();

    const added = await rules.addComment(
      people.dev,
      people.key,
      { body: "@Out Sider hi", mentionIds: [people.outsider.id] },
      clock.now(),
    );

    expect(added).toEqual({ ok: false, refusal: "MentionNotProjectMember" });
    const shown = await rules.showComments(people.dev, people.key);
    expect(shown.ok && shown.value.comments).toEqual([]);
  });

  it("replaces the mentions when the author edits the comment", async () => {
    const people = await givenProject();
    const comment = await givenComment(people, people.dev, "@Olga Owner look", [people.owner.id]);

    await rules.editComment(
      people.dev,
      comment.id,
      { body: "@Sam Master look", mentionIds: [people.master.id] },
      clock.now(),
    );

    const shown = await rules.showComments(people.dev, people.key);
    expect(shown.ok && shown.value.comments[0]?.mentions).toEqual([{ id: people.master.id, name: "Sam Master" }]);
  });
});
