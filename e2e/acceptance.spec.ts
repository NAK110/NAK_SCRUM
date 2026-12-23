import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenStoryInReview(page: Page, baseURL: string, projectKey: string) {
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
    data: { name: "Accept work", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;

  await signIn(emailOf("dev"), "Dev Member");
  await signIn(emailOf("owner"), "Olga Owner");
  await page.request.post(`/api/projects/${projectId}/epics`, { data: { title: "Accounts", description: "" }, headers });
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"], epicKey: `${projectKey}-1` },
    headers,
  });

  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/projects/${projectId}/members`, { data: { personId: ids.dev }, headers });
  await page.request.post(`/api/work-items/${projectKey}-2/story-points`, { data: { storyPoints: 5 }, headers });
  const sprint = await page.request.post(`/api/projects/${projectId}/sprints`, {
    data: { name: "Sprint 1", goal: "Let people recover accounts", startDate: "2026-03-02" },
    headers,
  });
  const sprintId = (await sprint.json()).id as number;
  await page.request.post(`/api/sprints/${sprintId}/items`, { data: { key: `${projectKey}-2` }, headers });
  await page.request.post(`/api/work-items/${projectKey}-2/assignee`, { data: { assigneeId: ids.dev }, headers });
  await page.request.post(`/api/work-items/${projectKey}-2/timeline`, { data: { startDate: "2026-03-02", dueDate: "2026-03-06" }, headers });
  await page.request.post(`/api/sprints/${sprintId}/start`, { data: {}, headers });

  await signIn(emailOf("dev"), "Dev Member");
  await page.request.post(`/api/work-items/${projectKey}-2/status`, { data: { status: "in_progress" }, headers });
  await page.request.post(`/api/work-items/${projectKey}-2/status`, { data: { status: "in_review" }, headers });
  return { signIn, emailOf };
}

test("the Product Owner accepts a Story in review, and the Epic becomes Done", async ({ page, baseURL }) => {
  const { signIn, emailOf } = await givenStoryInReview(page, baseURL!, "ACA");

  await signIn(emailOf("master"), "Sam Master");
  await page.goto("/work-items/ACA-2");
  await expect(page.getByRole("complementary", { name: "Details" })).toContainText("In Review");
  await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);

  await signIn(emailOf("owner"), "Olga Owner");
  await page.goto("/");
  await page.getByRole("link", { name: "Waiting for Acceptance" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for Acceptance" })).toBeVisible();
  await expect(page.getByText("1 item is waiting for your decision.")).toBeVisible();
  const card = page.getByRole("main").getByRole("listitem").filter({ hasText: "ACA-2" });
  for (const fact of ["Reset my password", "Accept work", "Sprint 1", "Dev Member", "5 points"]) await expect(card).toContainText(fact);
  await expect(card.getByRole("img", { name: "Story" })).toBeVisible();

  await card.getByRole("button", { name: "Review ACA-2" }).click();
  const drawer = page.getByRole("dialog", { name: "ACA-2" });
  await expect(drawer.getByRole("button", { name: "Send back" })).toBeVisible();
  await drawer.getByRole("button", { name: "Accept" }).click();
  await expect(drawer.getByText("Accepted by Olga Owner on")).toBeVisible();
  await expect(drawer.getByRole("button", { name: "Accept" })).toHaveCount(0);
  await drawer.getByRole("button", { name: "Close" }).click();

  await expect(page).toHaveURL(/\/awaiting-acceptance$/);
  await expect(card).toHaveCount(0);
  await expect(page.getByText("No Story or Bug is waiting in In Review")).toBeVisible();

  await page.goto("/work-items/ACA-1");
  await expect(page.getByText("1 of 1 Stories are Done. This Epic is Done.")).toBeVisible();
});

test("the Product Owner sends a Story back with a comment", async ({ page, baseURL }) => {
  const { signIn, emailOf } = await givenStoryInReview(page, baseURL!, "ACB");
  await signIn(emailOf("owner"), "Olga Owner");

  await page.goto("/work-items/ACB-2");
  await page.getByRole("button", { name: "Send back" }).click();
  await page.getByRole("textbox", { name: "Reason for sending it back" }).fill("The link must expire");
  await page.getByRole("button", { name: "Send back" }).click();

  await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);
  await expect(page.getByText("The link must expire")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Details" }).getByText("In Progress", { exact: true })).toBeVisible();
});
