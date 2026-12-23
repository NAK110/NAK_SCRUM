import { expect, test } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";
import { createSprint, moveTo } from "./helpers";

test("a full Sprint: write, estimate, plan, assign, start, review, accept, and close with one unfinished item", async ({ page, baseURL }) => {
  const headers = { origin: baseURL! };
  const projectKey = "FUL";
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
    data: { name: "Full Sprint", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;
  await signIn(emailOf("dev"), "Dev Member");
  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/projects/${projectId}/members`, { data: { personId: ids.dev }, headers });

  await signIn(emailOf("owner"), "Olga Owner");
  await page.goto(`/projects/${projectId}/backlog`);
  await page.getByRole("button", { name: "Create Work Item" }).click();
  const dialog = page.getByRole("dialog", { name: "Create a Work Item" });
  await page.getByLabel("Title").fill("Reset my password");
  await page.getByLabel("Description").fill("As a user I want to reset my password.");
  await page.getByRole("button", { name: "Add criterion" }).click();
  await page.getByLabel("Acceptance criterion 1").fill("A reset link arrives");
  await page.getByRole("button", { name: "Create Story" }).click();
  await expect(dialog.getByRole("status")).toContainText("Created FUL-1");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Change my email", description: "As a user...", acceptanceCriteria: ["A mail arrives"] },
    headers,
  });

  await signIn(emailOf("master"), "Sam Master");
  await page.goto("/work-items/FUL-1");
  await page.getByLabel("Story Points").selectOption("5");
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();
  await page.request.post("/api/work-items/FUL-2/story-points", { data: { storyPoints: 3 }, headers });

  await page.goto(`/projects/${projectId}/sprints`);
  await createSprint(page, "Sprint 1", "Let people recover accounts", "2026-03-02");
  await expect(page.getByRole("region", { name: "Sprint 1" })).toContainText("2 Mar to 15 Mar");
  await page.getByRole("link", { name: "FUL Backlog" }).click();
  await page.getByRole("button", { name: "Actions for FUL-1" }).click();
  await page.getByRole("menuitem", { name: "Move to Sprint 1" }).click();
  await page.getByRole("link", { name: "FUL Sprints" }).click();
  await expect(page.getByRole("list", { name: "Items in Sprint 1", exact: true })).toContainText("FUL-1");
  await page.getByRole("link", { name: "FUL Backlog" }).click();
  await page.getByRole("button", { name: "Actions for FUL-2" }).click();
  await page.getByRole("menuitem", { name: "Move to Sprint 1" }).click();
  await page.getByRole("link", { name: "FUL Sprints" }).click();
  await expect(page.getByRole("list", { name: "Items in Sprint 1", exact: true })).toContainText("FUL-2");

  await page.goto("/work-items/FUL-1");
  await page.getByRole("combobox", { name: /Assignee/ }).selectOption({ label: "Dev Member" });
  await expect(page.getByRole("combobox", { name: /Assignee/ })).toHaveValue(/\d+/);
  await page.getByLabel("Timeline start date").fill("2026-03-02");
  await page.getByLabel("Timeline due date").fill("2026-03-06");
  await page.getByRole("button", { name: "Save Timeline" }).click();
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Changed the Timeline" })).toContainText("2026-03-02 to 2026-03-06");
  await page.request.post("/api/work-items/FUL-2/assignee", { data: { assigneeId: ids.dev }, headers });
  await page.request.post("/api/work-items/FUL-2/timeline", { data: { startDate: "2026-03-02", dueDate: "2026-03-06" }, headers });

  await page.goto(`/projects/${projectId}/sprints`);
  await page.getByRole("button", { name: "Start Sprint 1" }).click();
  await expect(page.getByRole("button", { name: "Close Sprint 1" })).toBeVisible();

  await signIn(emailOf("dev"), "Dev Member");
  await page.goto(`/projects/${projectId}/board`);
  await moveTo(page, "FUL-1", "In Progress");
  await expect(page.getByRole("region", { name: "In Progress" })).toContainText("FUL-1");
  await moveTo(page, "FUL-1", "In Review");
  await expect(page.getByRole("region", { name: "In Review" })).toContainText("FUL-1");
  await moveTo(page, "FUL-2", "In Progress");
  await expect(page.getByRole("region", { name: "In Progress" })).toContainText("FUL-2");
  await moveTo(page, "FUL-2", "In Review");
  await expect(page.getByRole("region", { name: "In Review" })).toContainText("FUL-2");

  await signIn(emailOf("owner"), "Olga Owner");
  await page.goto("/work-items/FUL-1");
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByText("Accepted by Olga Owner on")).toBeVisible();

  await signIn(emailOf("master"), "Sam Master");
  await page.goto(`/projects/${projectId}/sprints`);
  await page.getByRole("button", { name: "Close Sprint 1" }).click();
  const panel = page.getByRole("dialog", { name: "Close Sprint 1" });
  await panel.getByRole("button", { name: "Close Sprint 1" }).click();
  await expect(panel.getByRole("alert")).toContainText("Every unfinished item needs a destination before the Sprint can close. Still needed: FUL-2.");

  await page.getByRole("combobox", { name: "Destination of FUL-2" }).selectOption({ label: "Top of the Backlog" });
  await panel.getByRole("button", { name: "Close Sprint 1" }).click();

  const closed = page.getByRole("region", { name: "Sprint 1" });
  await expect(closed).toContainText("2 Mar to 15 Mar · 5 points accepted · 5 points in total");
  await expect(page.getByRole("list", { name: "Finished items in Sprint 1" })).toHaveCount(0);
  await closed.getByText("5 points accepted").click();
  await expect(closed.getByRole("img", { name: "Burndown chart of Sprint 1" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Finished items in Sprint 1", exact: true })).toContainText("FUL-1");
  await expect(page.getByRole("list", { name: "Unfinished items in Sprint 1", exact: true })).toContainText("FUL-2");
  await expect(page.getByRole("list", { name: "Unfinished items in Sprint 1", exact: true })).toContainText("In Review at closing");
  await expect(page.getByRole("list", { name: "Unfinished items in Sprint 1", exact: true })).toContainText("Sent to the Backlog");
  await page.getByRole("link", { name: "FUL Backlog" }).click();
  await expect(page.getByRole("list", { name: "Backlog" }).getByRole("listitem").first()).toContainText("FUL-2");

  await page.goto("/work-items/FUL-2");
  await expect(page.getByRole("complementary", { name: "Details" }).getByText("In Progress", { exact: true })).toBeVisible();
});
