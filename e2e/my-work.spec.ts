import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

const todayInPhnomPenh = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Phnom_Penh" }).format(new Date());
const daysFromToday = (days: number) => new Date(Date.parse(`${todayInPhnomPenh}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

async function givenActiveSprint(page: Page, baseURL: string, projectKey: string, { startDate = "2026-03-02", dueDate = "2026-03-06" } = {}) {
  const headers = { origin: baseURL };
  const signIn = (email: string, name: string) =>
    page.request.post("/api/auth/test/sign-in", { data: { email, name }, headers });
  const emailOf = (role: string) => `${projectKey.toLowerCase()}.${role}@nak.test`;

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const ids: Record<string, number> = {};
  for (const role of ["owner", "master", "dev"]) {
    const response = await page.request.post("/api/people/invitations", { data: { email: emailOf(role) }, headers });
    ids[role] = (await response.json()).id;
  }
  const project = await page.request.post("/api/projects", {
    data: { name: "Daily work", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;

  await signIn(emailOf("dev"), "Dev Member");
  await signIn(emailOf("owner"), "Olga Owner");
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] },
    headers,
  });

  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/projects/${projectId}/members`, { data: { personId: ids.dev }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/story-points`, { data: { storyPoints: 5 }, headers });
  const sprint = await page.request.post(`/api/projects/${projectId}/sprints`, {
    data: { name: "Sprint 1", goal: "Let people recover accounts", startDate },
    headers,
  });
  const sprintId = (await sprint.json()).id as number;
  await page.request.post(`/api/sprints/${sprintId}/items`, { data: { key: `${projectKey}-1` }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/assignee`, { data: { assigneeId: ids.dev }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/timeline`, { data: { startDate, dueDate }, headers });
  await page.request.post(`/api/sprints/${sprintId}/start`, { data: {}, headers });
  return { projectId, signIn, emailOf, devId: ids.dev };
}

test("an Assignee marks an item Blocked with a reason, it shows on My Work and the Board, and the Scrum Master removes it", async ({ page, baseURL }) => {
  const { projectId, signIn, emailOf } = await givenActiveSprint(page, baseURL!, "MYW");
  await signIn(emailOf("dev"), "Dev Member");

  await page.goto("/my-work");
  const row = page.getByRole("region", { name: "Overdue and Blocked" }).getByRole("listitem").filter({ hasText: "MYW-1" });
  await expect(row).toContainText("Reset my password");
  await expect(row).toContainText("Daily work");
  await expect(row).toContainText("6 Mar");
  await expect(row).toContainText("Overdue");
  await expect(row).not.toContainText("Blocked");

  await row.getByRole("link").click();
  await page.getByRole("textbox", { name: "Reason for Blocked" }).fill("Waiting for the staging server");
  await page.getByRole("button", { name: "Mark as Blocked" }).click();
  await expect(page.getByText("Reason: Waiting for the staging server")).toBeVisible();
  const details = page.getByRole("complementary", { name: "Details" });
  const blockedMark = details.getByRole("region", { name: "Blocked" });
  await expect(blockedMark).toContainText("Reason: Waiting for the staging server");
  expect((await blockedMark.boundingBox())!.y).toBeLessThan((await details.getByText("Status", { exact: true }).boundingBox())!.y);
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Marked as Blocked" })).toBeVisible();

  await page.goto("/my-work");
  await expect(row).toContainText("Blocked");
  await expect(row).toContainText("Reason: Waiting for the staging server");

  await signIn(emailOf("master"), "Sam Master");
  await page.goto(`/projects/${projectId}/board`);
  const todo = page.getByRole("region", { name: "To Do" });
  await expect(todo).toContainText("MYW-1");
  await expect(todo).toContainText("Blocked");
  await expect(todo).toContainText("Reason: Waiting for the staging server");

  await page.goto("/work-items/MYW-1");
  await page.getByRole("button", { name: "Remove Blocked mark" }).click();
  await expect(page.getByRole("button", { name: "Mark as Blocked" })).toBeVisible();
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Removed the Blocked mark" })).toBeVisible();
  await page.goto(`/projects/${projectId}/board`);
  await expect(page.getByRole("region", { name: "To Do" })).not.toContainText("Blocked");
});

test("My Work groups items by urgency, and hides a group with no items", async ({ page, baseURL }) => {
  const dates = { startDate: daysFromToday(-5), dueDate: daysFromToday(5) };
  const { signIn, emailOf, devId } = await givenActiveSprint(page, baseURL!, "MYG", dates);
  const post = async (path: string, data: unknown) => {
    const response = await page.request.post(path, { data, headers: { origin: baseURL! } });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
  };
  const tasks = [
    { key: "MYG-2", title: "Late by a day", due: -1 },
    { key: "MYG-3", title: "Due today", due: 0 },
    { key: "MYG-4", title: "Due tomorrow", due: 1 },
    { key: "MYG-5", title: "Due in two days", due: 2 },
    { key: "MYG-6", title: "No date yet", due: null },
    { key: "MYG-7", title: "Finished late", due: -2 },
  ];
  await signIn(emailOf("dev"), "Dev Member");
  for (const task of tasks) await post("/api/work-items/MYG-1/tasks", { title: task.title, description: "..." });
  await signIn(emailOf("master"), "Sam Master");
  await post("/api/work-items/MYG-1/blocked", { reason: "No access" });
  for (const { key, due } of tasks) {
    await post(`/api/work-items/${key}/assignee`, { assigneeId: devId });
    if (due !== null) await post(`/api/work-items/${key}/timeline`, { startDate: dates.startDate, dueDate: daysFromToday(due) });
  }
  await signIn(emailOf("dev"), "Dev Member");
  await post("/api/work-items/MYG-7/status", { status: "in_progress" });
  await post("/api/work-items/MYG-7/status", { status: "done" });

  await page.goto("/my-work");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([/^Overdue and Blocked/, /^Due soon/, /^Later/]);
  const rowsIn = (group: string) => page.getByRole("region", { name: group }).getByRole("listitem");
  await expect(rowsIn("Overdue and Blocked")).toContainText([/MYG-2.*Overdue/, /MYG-1.*No access/]);
  await expect(rowsIn("Due soon")).toContainText([/MYG-3/, /MYG-4/]);
  await expect(rowsIn("Later")).toContainText([/MYG-5/, /MYG-6.*No due date/]);
  // * The server leaves finished items out of My Work, so MYG-7 is gone and the Done group stays hidden.
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(6);

  const task = rowsIn("Due soon").filter({ hasText: "MYG-3" });
  for (const fact of ["Due today", "Daily work", "Sprint 1", "in MYG-1", "To Do"]) await expect(task).toContainText(fact);
  await expect(task.getByRole("img", { name: "Task" })).toBeVisible();

  await signIn(emailOf("owner"), "Olga Owner");
  await page.goto("/my-work");
  await expect(page.getByText("Nothing is assigned to you in an active Sprint.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0);
});

test("the Product Owner can read the Blocked reason but not change it", async ({ page, baseURL }) => {
  const { signIn, emailOf } = await givenActiveSprint(page, baseURL!, "MYX");
  await signIn(emailOf("master"), "Sam Master");
  await page.request.post("/api/work-items/MYX-1/blocked", { data: { reason: "No access" }, headers: { origin: baseURL! } });

  await signIn(emailOf("owner"), "Olga Owner");
  await page.goto("/work-items/MYX-1");
  await expect(page.getByText("Reason: No access")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Blocked mark" })).toHaveCount(0);
});
