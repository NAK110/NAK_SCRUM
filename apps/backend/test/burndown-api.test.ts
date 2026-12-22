import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { givenPlannedSprint, givenProject, givenStoryInSprint } from "./fixtures";
import { db, resetDatabase, rules } from "./helpers";
import { startApp } from "./http";

let app: Awaited<ReturnType<typeof startApp>>;

beforeEach(async () => {
  await resetDatabase();
  app = await startApp({ NODE_ENV: "test", ENABLE_TEST_SIGN_IN: "true" });
});
afterEach(() => app.close());
afterAll(() => db.$disconnect());

describe("reading a Burndown over HTTP", () => {
  it("returns the days to a member, and refuses a planned Sprint, an outsider, and a visitor who isn't signed in", async () => {
    const people = await givenProject();
    const sprint = await givenPlannedSprint(people);
    const story = await givenStoryInSprint(people, sprint.id);
    const now = new Date("2026-03-02T01:00:00.000Z");
    await rules.assignWorkItem(people.master, story.key, people.dev.id, now);
    await rules.setTimeline(people.master, story.key, { startDate: "2026-03-02", dueDate: "2026-03-06" }, now);
    const dev = await app.signInAs("dev@nak.test", "Dev Member");
    const outsider = await app.signInAs("out@nak.test", "Out Sider");
    const path = `/api/sprints/${sprint.id}/burndown`;

    const planned = await app.request(path, { cookie: dev });
    await rules.startSprint(people.master, sprint.id, now);
    const shown = await app.request(path, { cookie: dev });
    const refused = await app.request(path, { cookie: outsider });
    const anonymous = await app.request(path);

    expect(planned).toMatchObject({ status: 409, body: { refusal: "SprintNotStarted" } });
    expect(shown.status).toBe(200);
    expect(shown.body.days[0]).toEqual({ date: "2026-03-02", remaining: 5, ideal: 5 });
    expect(refused).toMatchObject({ status: 403, body: { refusal: "NotProjectMember" } });
    expect(anonymous.status).toBe(401);
  });
});
