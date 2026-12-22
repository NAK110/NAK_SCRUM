import { givenAdministrator, givenMember, rules } from "./helpers";

export async function givenProject(sprintLengthDays?: number) {
  const admin = await givenAdministrator();
  const owner = await givenMember(admin, "olga@nak.test", "Olga Owner");
  const master = await givenMember(admin, "sam@nak.test", "Sam Master");
  const dev = await givenMember(admin, "dev@nak.test", "Dev Member");
  const tester = await givenMember(admin, "tess@nak.test", "Tess Tester");
  const outsider = await givenMember(admin, "out@nak.test", "Out Sider");
  const created = await rules.createProject(admin, {
    name: "Nak",
    key: "NAK",
    productOwnerId: owner.id,
    scrumMasterId: master.id,
    sprintLengthDays,
  });
  if (!created.ok) throw new Error(`could not create the Project: ${created.refusal}`);
  await rules.addTeamMember(master, created.value.id, dev.id);
  await rules.addTeamMember(master, created.value.id, tester.id);
  return { admin, owner, master, dev, tester, outsider, project: created.value };
}

export const storyContent = { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] };

export type People = Awaited<ReturnType<typeof givenProject>>;

export type PointValue = 1 | 2 | 3 | 5 | 8 | 13;

export const sprintContent = { name: "Sprint 1", goal: "Let people recover accounts", startDate: "2026-03-02" };

export async function givenPlannedSprint(people: People, overrides: Partial<typeof sprintContent> = {}) {
  const created = await rules.createSprint(people.master, people.project.id, { ...sprintContent, ...overrides });
  if (!created.ok) throw new Error(`could not create the Sprint: ${created.refusal}`);
  return created.value;
}

export async function givenReadyStory(people: People, title = "Reset my password", storyPoints: PointValue = 5) {
  const now = new Date("2026-03-01T01:00:00.000Z");
  const created = await rules.createStory(
    people.owner,
    people.project.id,
    { ...storyContent, title },
    now,
  );
  if (!created.ok) throw new Error(`could not create the Story: ${created.refusal}`);
  const estimated = await rules.setStoryPoints(people.master, created.value.key, storyPoints, now);
  if (!estimated.ok) throw new Error(`could not estimate the Story: ${estimated.refusal}`);
  return created.value;
}

export async function givenReadyBug(people: People, title = "Sign in does nothing", storyPoints: PointValue = 3) {
  const now = new Date("2026-03-01T01:00:00.000Z");
  const created = await rules.createBug(people.dev, people.project.id, { title, description: "", stepsToReproduce: "Click Sign in" }, now);
  if (!created.ok) throw new Error(`could not report the Bug: ${created.refusal}`);
  const estimated = await rules.setStoryPoints(people.master, created.value.key, storyPoints, now);
  if (!estimated.ok) throw new Error(`could not estimate the Bug: ${estimated.refusal}`);
  return created.value;
}

export async function givenTask(people: People, storyKey: string, title = "Send the link") {
  const created = await rules.createTask(people.master, storyKey, { title, description: "" }, new Date("2026-03-01T01:00:00.000Z"));
  if (!created.ok) throw new Error(`could not create the Task: ${created.refusal}`);
  return created.value;
}

export async function givenStoryInSprint(people: People, sprintId: number, title?: string) {
  const story = await givenReadyStory(people, title);
  const added = await rules.addToSprint(people.master, sprintId, story.key, { now: new Date("2026-03-01T01:00:00.000Z") });
  if (!added.ok) throw new Error(`could not plan the Story: ${added.refusal}`);
  return story;
}

export async function givenActiveSprint(people: People, overrides: Partial<typeof sprintContent> = {}) {
  const sprint = await givenPlannedSprint(people, overrides);
  const story = await givenStoryInSprint(people, sprint.id);
  const now = new Date("2026-03-01T01:00:00.000Z");
  const assigned = await rules.assignWorkItem(people.master, story.key, people.dev.id, now);
  if (!assigned.ok) throw new Error(`could not assign the Story: ${assigned.refusal}`);
  const dated = await rules.setTimeline(people.master, story.key, { startDate: sprint.startDate, dueDate: sprint.startDate }, now);
  if (!dated.ok) throw new Error(`could not set the Timeline: ${dated.refusal}`);
  const started = await rules.startSprint(people.master, sprint.id, now);
  if (!started.ok) throw new Error(`could not start the Sprint: ${started.refusal}`);
  return started.value;
}
