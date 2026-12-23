/// <reference lib="dom" />
import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

const url = `https://staging.portal.example-company.test/account/recovery/confirm?token=${"eyJhbGciOiJIUzI1NiJ9".repeat(5)}`;
const longEmail = (who: string) => `lay.${who}.${"x".repeat(40)}@${"y".repeat(60)}.nak.test`;
const activeSprint = `Sprint-${"recovery".repeat(10)}`;
const plannedSprint = `Sprint-${"payments".repeat(10)}`;
const sizes = [
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
];

// * A table or a long line can spill or scroll inside its own box without making the page wider, so each box is checked too.
function overflows(page: Page) {
  return page.getByRole("main").evaluate((main) => {
    const visible = main.getBoundingClientRect().left + main.clientWidth;
    const found: string[] = [];
    for (const element of [main, ...main.querySelectorAll<HTMLElement>("*")]) {
      if (element.closest(".sr-only") || element.matches("input, textarea, select, option")) continue;
      const spills = element.scrollWidth > element.clientWidth + 1 && element.clientWidth > 1;
      if (spills) found.push(`${element.tagName} spills: ${element.textContent?.slice(0, 50)}`);
    }
    for (const control of main.querySelectorAll<HTMLElement>("a, button, input, textarea, select")) {
      if (control.closest(".sr-only")) continue;
      if (control.getBoundingClientRect().right > visible + 1) {
        found.push(`${control.tagName} off screen: ${control.getAttribute("aria-label") ?? control.textContent?.slice(0, 50)}`);
      }
    }
    return found;
  });
}

async function expectToFit(page: Page, path: string, loaded: string) {
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.goto(path);
    await expect(page.getByRole("main").getByText(loaded).first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect.soft(await overflows(page), `${path} at ${size.width}px`).toEqual([]);
  }
}

test("long unbroken text never pushes a page sideways or a control off screen", async ({ page, baseURL }) => {
  // * One test loads every page at two widths, which no longer fits in the default time.
  test.slow();
  const headers = { origin: baseURL! };
  const post = async (path: string, data: unknown) => {
    const response = await page.request.post(path, { data, headers });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return response.json();
  };
  const signIn = (email: string, name: string) => post("/api/auth/test/sign-in", { email, name });

  await expectToFit(page, "/sign-in?error=PersonDeactivated", "Development sign-in");

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const ids: Record<string, number> = {};
  for (const who of ["owner", "master", "dev", "spare"]) {
    ids[who] = (await post("/api/people/invitations", { email: longEmail(who) })).id;
  }
  const projectId = (await post("/api/projects", { name: "Layout", key: "LAY", productOwnerId: ids.owner, scrumMasterId: ids.master })).id as number;
  await signIn(longEmail("dev"), "Dara Sok");
  await signIn(longEmail("spare"), "Vibol Viewer");

  await signIn(longEmail("owner"), "Olga Owner");
  const epic = { title: `Accounts ${url}`.slice(0, 200), description: url };
  await post(`/api/projects/${projectId}/epics`, epic);
  const story = { title: `Story ${url}`.slice(0, 200), description: url, acceptanceCriteria: [url] };
  await post(`/api/projects/${projectId}/stories`, { ...story, epicKey: "LAY-1" });
  const bug = { title: `Bug ${url}`.slice(0, 200), description: url, stepsToReproduce: url, priority: "high" };
  await post(`/api/projects/${projectId}/bugs`, bug);
  await post(`/api/projects/${projectId}/stories`, { ...story, title: "A Ready Story whose title is long enough to widen a list of choices on a phone screen" });
  await post(`/api/projects/${projectId}/stories`, { ...story, title: `Planned ${url}`.slice(0, 200) });
  await post("/api/work-items/LAY-2/edit", { ...story, epicKey: "LAY-1", description: `${url}&again`, version: 1 });

  await signIn(longEmail("master"), "Sam Master");
  await post(`/api/projects/${projectId}/members`, { personId: ids.dev });
  for (const key of ["LAY-2", "LAY-3", "LAY-4", "LAY-5"]) await post(`/api/work-items/${key}/story-points`, { storyPoints: 5 });
  const active = (await post(`/api/projects/${projectId}/sprints`, { name: activeSprint, goal: url, startDate: "2026-03-02" })).id;
  const planned = (await post(`/api/projects/${projectId}/sprints`, { name: plannedSprint, goal: url, startDate: "2026-03-16" })).id;
  for (const key of ["LAY-2", "LAY-3"]) {
    await post(`/api/sprints/${active}/items`, { key });
    await post(`/api/work-items/${key}/assignee`, { assigneeId: ids.dev });
    await post(`/api/work-items/${key}/timeline`, { startDate: "2026-03-02", dueDate: "2026-03-06" });
  }
  await post(`/api/sprints/${active}/start`, {});
  await post(`/api/sprints/${planned}/items`, { key: "LAY-5" });

  await signIn(longEmail("dev"), "Dara Sok");
  await post("/api/work-items/LAY-2/tasks", { title: `Task ${url}`.slice(0, 200), description: url });
  for (const key of ["LAY-1", "LAY-2", "LAY-3", "LAY-6"]) await post(`/api/work-items/${key}/comments`, { body: url, mentionIds: [] });
  await post(`/api/sprints/${active}/retrospective`, { heading: "went_well", text: url });

  for (const status of ["in_progress", "in_review"]) await post("/api/work-items/LAY-3/status", { status });

  await signIn(longEmail("master"), "Sam Master");
  for (const key of ["LAY-2", "LAY-3", "LAY-6"]) await post(`/api/work-items/${key}/blocked`, { reason: url });

  await signIn(longEmail("dev"), "Dara Sok");
  await expectToFit(page, "/", "points accepted");
  await expect(page.getByRole("region", { name: "Needs you" })).toBeVisible();
  await signIn(longEmail("master"), "Sam Master");

  for (const key of ["LAY-1", "LAY-2", "LAY-3", "LAY-6"]) await expectToFit(page, `/work-items/${key}`, "Times are in Phnom Penh time.");
  // * The edit form and the History only show after a click, so they are checked apart from the pages as they load.
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.goto("/work-items/LAY-2");
    await page.getByRole("tab", { name: "History" }).click();
    await page.getByRole("button", { name: "Archive Story" }).click();
    expect.soft(await overflows(page), `History and Archive at ${size.width}px`).toEqual([]);
  }
  await signIn(longEmail("owner"), "Olga Owner");
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.goto("/work-items/LAY-2");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(page.getByLabel("Title")).toBeVisible();
    expect.soft(await overflows(page), `the edit form at ${size.width}px`).toEqual([]);
  }
  await signIn(longEmail("master"), "Sam Master");
  await expectToFit(page, `/projects/${projectId}/members`, "Sam Master");
  await expectToFit(page, `/projects/${projectId}/sprints`, "New Sprint");
  await expectToFit(page, `/projects/${projectId}/backlog`, "Planned");
  await expectToFit(page, `/projects/${projectId}/backlog?view=plan`, "Backlog");
  await expectToFit(page, `/projects/${projectId}/board`, "points accepted");
  await expectToFit(page, `/projects/${projectId}/retrospective`, "Times are in Phnom Penh time.");

  await signIn(longEmail("dev"), "Dara Sok");
  await expectToFit(page, "/notifications", "assigned LAY-2 to you.");
  await expectToFit(page, "/my-work", "Overdue and Blocked");

  await signIn(longEmail("owner"), "Olga Owner");
  await expectToFit(page, "/awaiting-acceptance", "waiting for your decision");

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  await expectToFit(page, `/projects/${projectId}/members`, "Replace a role");
  await page.getByRole("button", { name: "Replace a role" }).click();
  const roles = page.getByRole("dialog", { name: "Replace a role" });
  await expect(roles).toBeVisible();
  expect(await roles.evaluate((element) => element.scrollWidth - element.clientWidth), "roles panel at 390px").toBeLessThanOrEqual(1);
  await expectToFit(page, "/people", "Copy link");

  // * Last, because it deactivates the Assignee and closes the Sprint that the pages above show.
  await post(`/api/people/${ids.dev}/deactivate`, {});
  await signIn(longEmail("master"), "Sam Master");
  await expectToFit(page, `/projects/${projectId}/sprints`, "Open work without an active Assignee");
  await post(`/api/sprints/${active}/close`, { destinations: ["LAY-2", "LAY-3"].map((key) => ({ key, sprintId: null })) });
  await expectToFit(page, `/projects/${projectId}/sprints`, "points accepted");
  await page.getByText("points accepted").click();
  await expect(page.getByRole("list", { name: `Unfinished items in ${activeSprint}` })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect.soft(await overflows(page), "unfolded closed Sprint at 390px").toEqual([]);
  await page.getByRole("button", { name: `Edit ${plannedSprint}` }).click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth), "side panel at 390px").toBeLessThanOrEqual(1);
});
