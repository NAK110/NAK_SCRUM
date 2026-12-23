import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

// * The dates are relative to the Phnom Penh day, so Overdue, Due soon, and the days left stay true whenever the tests run.
const fromToday = (days: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Phnom_Penh" }).format(Date.now() + days * 86_400_000);

function api(page: Page, baseURL: string) {
  const headers = { origin: baseURL };
  const post = async (path: string, data: unknown) => {
    const response = await page.request.post(path, { data, headers });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return response.json();
  };
  return { post, signIn: (email: string, name: string) => post("/api/auth/test/sign-in", { email, name }) };
}

// * One Project with a Product Owner, a Scrum Master, and a Team Member who has signed in, so each has a name.
async function givenProject(page: Page, baseURL: string, key: string, name: string) {
  const { post, signIn } = api(page, baseURL);
  const emailOf = (role: string) => `${key.toLowerCase()}.${role.toLowerCase()}@nak.test`;
  const people = { productOwner: "Olga Owner", scrumMaster: "Sam Master", teamMember: "Tess Member" };
  const as = (role: keyof typeof people) => signIn(emailOf(role), people[role]);

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const ids: Record<string, number> = {};
  for (const role of Object.keys(people)) ids[role] = (await post("/api/people/invitations", { email: emailOf(role) })).id;
  const projectId = (await post("/api/projects", { name, key, productOwnerId: ids.productOwner, scrumMasterId: ids.scrumMaster })).id as number;
  for (const role of ["productOwner", "teamMember", "scrumMaster"] as const) await as(role);
  await post(`/api/projects/${projectId}/members`, { personId: ids.teamMember });
  return { projectId, ids, as, post };
}

// * Makes Stories with 5 points each, puts them in a new active Sprint, and assigns them to the Team Member.
async function givenSprint(project: Awaited<ReturnType<typeof givenProject>>, key: string, startDate: string, stories: { title: string; dueDate: string }[]) {
  const { projectId, ids, as, post } = project;
  await as("productOwner");
  for (const { title } of stories) await post(`/api/projects/${projectId}/stories`, { title, description: "As a user...", acceptanceCriteria: ["It works"] });
  await as("scrumMaster");
  const sprintId = (await post(`/api/projects/${projectId}/sprints`, { name: "Sprint 7", goal: "Let people book a visit", startDate })).id as number;
  for (const [index, { dueDate }] of stories.entries()) {
    const item = `${key}-${index + 1}`;
    await post(`/api/work-items/${item}/story-points`, { storyPoints: 5 });
    await post(`/api/sprints/${sprintId}/items`, { key: item });
    await post(`/api/work-items/${item}/assignee`, { assigneeId: ids.teamMember });
    await post(`/api/work-items/${item}/timeline`, { startDate, dueDate });
  }
  await post(`/api/sprints/${sprintId}/start`, {});
}

async function sendToReview(project: Awaited<ReturnType<typeof givenProject>>, key: string) {
  await project.as("teamMember");
  await project.post(`/api/work-items/${key}/status`, { status: "in_review" });
}

test("Needs you lists what is Overdue, Blocked, Due soon, or waiting for Acceptance, once each", async ({ page, baseURL }) => {
  const project = await givenProject(page, baseURL!, "HNY", "Attention");
  await givenSprint(project, "HNY", fromToday(-3), [
    { title: "Send the SMS", dueDate: fromToday(-1) },
    { title: "Pick a visit time", dueDate: fromToday(5) },
    { title: "Fix the date picker", dueDate: fromToday(1) },
    { title: "Print the receipt", dueDate: fromToday(5) },
    { title: "Scan a shelf label", dueDate: fromToday(5) },
  ]);
  await project.as("scrumMaster");
  await project.post("/api/work-items/HNY-2/blocked", { reason: "Waiting for opening hours" });
  await sendToReview(project, "HNY-5");

  await page.goto("/");
  const needsYou = page.getByRole("region", { name: "Needs you" });
  const rows = needsYou.getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText(/Overdue.*HNY-1.*Send the SMS/);
  await expect(rows.nth(1)).toContainText(/Blocked.*Reason: Waiting for opening hours.*HNY-2|Blocked.*HNY-2.*Reason: Waiting for opening hours/);
  await expect(rows.nth(2)).toContainText(/Due soon.*HNY-3/);

  await project.as("productOwner");
  await page.goto("/");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(/To accept.*HNY-5.*Scan a shelf label.*Tess Member/);

  await rows.first().getByRole("link").click();
  await expect(page).toHaveURL(/\/work-items\/HNY-5$/);

  await project.as("scrumMaster");
  await page.goto("/");
  await expect(page.getByRole("article", { name: "Attention" })).toBeVisible();
  await expect(needsYou).toHaveCount(0);
});

test("each Project has a card with its role, active Sprint, progress, members, and links", async ({ page, baseURL }) => {
  const running = await givenProject(page, baseURL!, "HCA", "Card running");
  await givenSprint(running, "HCA", fromToday(-3), [
    { title: "Accepted one", dueDate: fromToday(5) },
    { title: "Open one", dueDate: fromToday(5) },
  ]);
  await sendToReview(running, "HCA-1");
  await running.as("productOwner");
  await running.post("/api/work-items/HCA-1/accept", {});

  await running.as("scrumMaster");
  await page.goto("/");
  const card = page.getByRole("article", { name: "Card running" });
  await expect(card).toContainText("You are Scrum Master");
  await expect(card).toContainText("Sprint 7");
  await expect(card).toContainText("Let people book a visit");
  await expect(card).toContainText("11 days left");
  await expect(card).toContainText("5 of 10 points accepted");
  await expect(card.getByRole("progressbar", { name: "Accepted points" })).toHaveAttribute("aria-valuenow", "5");
  const members = card.getByRole("list", { name: "Members" }).getByRole("listitem");
  await expect(members).toHaveCount(3);
  for (const name of ["Tess Member", "Olga Owner", "Sam Master"]) await expect(members.filter({ hasText: name })).toHaveCount(1);
  for (const [link, path] of [["Board", "board"], ["Backlog", "backlog"], ["Sprints", "sprints"]]) {
    await expect(card.getByRole("link", { name: link, exact: true })).toHaveAttribute("href", `/projects/${running.projectId}/${path}`);
  }
  await card.getByRole("link", { name: "HCA Card running" }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${running.projectId}/backlog$`));
});

test("a card says when the Sprint is past its end date and when there is none", async ({ page, baseURL }) => {
  const ended = await givenProject(page, baseURL!, "HCE", "Card ended");
  await givenSprint(ended, "HCE", "2026-03-02", [{ title: "Old work", dueDate: "2026-03-06" }]);
  await givenProject(page, baseURL!, "HCI", "Card idle");

  await api(page, baseURL!).signIn(e2eFirstAdminEmail, "Ada Admin");
  await page.goto("/");
  const card = page.getByRole("article", { name: "Card ended" });
  await expect(card).toContainText(/2 Mar.* to 15 Mar/);
  await expect(card).toContainText("Sprint has ended");
  await expect(card).toContainText("You are not a member");
  await expect(page.getByRole("article", { name: "Card idle" })).toContainText("No active Sprint.");
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});

test("New Project opens in a side panel, shows a refusal there, and closes once made", async ({ page, baseURL }) => {
  const { as } = await givenProject(page, baseURL!, "HNP", "Panel");
  await api(page, baseURL!).signIn(e2eFirstAdminEmail, "Ada Admin");
  await page.goto("/");
  await expect(page.getByLabel("Project name")).toHaveCount(0);

  await page.getByRole("button", { name: "New Project" }).click();
  const panel = page.getByRole("dialog", { name: "New Project" });
  await panel.getByLabel("Project name").fill("Second panel");
  await panel.getByLabel("Project key").fill("HNP");
  await panel.getByLabel("Product Owner").selectOption({ label: "Olga Owner (hnp.productowner@nak.test)" });
  await panel.getByLabel("Scrum Master").selectOption({ label: "Sam Master (hnp.scrummaster@nak.test)" });
  await panel.getByRole("button", { name: "Create Project" }).click();
  await expect(panel.getByRole("alert")).toBeVisible();

  // * A click outside must not throw away a half-filled form.
  await page.mouse.click(10, 10);
  await expect(panel.getByLabel("Project name")).toHaveValue("Second panel");

  await panel.getByLabel("Project key").fill("HNQ");
  await panel.getByRole("button", { name: "Create Project" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.getByRole("article", { name: "Second panel" })).toBeVisible();

  await as("teamMember");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Your Projects" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New Project" })).toHaveCount(0);
});

test("a card shows a long Project key in full", async ({ page, baseURL }) => {
  await givenProject(page, baseURL!, "WWWWWWWW10", "Card long key");
  await api(page, baseURL!).signIn(e2eFirstAdminEmail, "Ada Admin");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("article", { name: "Card long key" }).getByText("WWWWWWWW10", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("a person in no Project is told what happens next", async ({ page, baseURL }) => {
  const { post, signIn } = api(page, baseURL!);
  await signIn(e2eFirstAdminEmail, "Ada Admin");
  await post("/api/people/invitations", { email: "lone@nak.test" });
  await signIn("lone@nak.test", "Lone Person");

  await page.goto("/");
  await expect(page.getByText("You are not in any Project yet.")).toBeVisible();
  await expect(page.getByText("An Administrator or a Scrum Master can add you to one.")).toBeVisible();
});
