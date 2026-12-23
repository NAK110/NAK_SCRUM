import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenActiveSprint(page: Page, baseURL: string, projectKey: string) {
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
    data: { name: "Sprint 1", goal: "Let people recover accounts", startDate: "2026-03-02" },
    headers,
  });
  const sprintId = (await sprint.json()).id as number;
  await page.request.post(`/api/sprints/${sprintId}/items`, { data: { key: `${projectKey}-1` }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/assignee`, { data: { assigneeId: ids.dev }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/timeline`, { data: { startDate: "2026-03-02", dueDate: "2026-03-06" }, headers });
  await page.request.post(`/api/sprints/${sprintId}/start`, { data: {}, headers });
  return { projectId, signIn, emailOf };
}

test("an Assignee marks an item Blocked with a reason, it shows on My Work and the Board, and the Scrum Master removes it", async ({ page, baseURL }) => {
  const { projectId, signIn, emailOf } = await givenActiveSprint(page, baseURL!, "MYW");
  await signIn(emailOf("dev"), "Dev Member");

  await page.goto("/my-work");
  const row = page.getByRole("row").filter({ hasText: "MYW-1" });
  await expect(row).toContainText("Reset my password");
  await expect(row).toContainText("Daily work");
  await expect(row).toContainText("2026-03-06");
  await expect(row).toContainText("Overdue");
  await expect(row).not.toContainText("Blocked");

  await row.getByRole("link", { name: "MYW-1" }).click();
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
  await expect(page.getByRole("row").filter({ hasText: "MYW-1" })).toContainText("Blocked");
  await expect(page.getByRole("row").filter({ hasText: "MYW-1" })).toContainText("Reason: Waiting for the staging server");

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

test("the Product Owner can read the Blocked reason but not change it", async ({ page, baseURL }) => {
  const { signIn, emailOf } = await givenActiveSprint(page, baseURL!, "MYX");
  await signIn(emailOf("master"), "Sam Master");
  await page.request.post("/api/work-items/MYX-1/blocked", { data: { reason: "No access" }, headers: { origin: baseURL! } });

  await signIn(emailOf("owner"), "Olga Owner");
  await page.goto("/work-items/MYX-1");
  await expect(page.getByText("Reason: No access")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Blocked mark" })).toHaveCount(0);
});
