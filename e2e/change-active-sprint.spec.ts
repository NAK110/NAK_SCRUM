import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenActiveSprint(page: Page, baseURL: string, projectKey: string) {
  const headers = { origin: baseURL };
  const post = (path: string, data: unknown) => page.request.post(path, { data, headers });
  const signIn = (email: string, name: string) => post("/api/auth/test/sign-in", { email, name });
  const emailOf = (role: string) => `${projectKey.toLowerCase()}.${role}@nak.test`;

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const ids: Record<string, number> = {};
  for (const role of ["owner", "master", "dev", "second"]) {
    ids[role] = (await (await post("/api/people/invitations", { email: emailOf(role) })).json()).id;
  }
  const project = await post("/api/projects", { name: "Change a Sprint", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master });
  const projectId = (await project.json()).id as number;

  await signIn(emailOf("dev"), "Dev Member");
  await signIn(emailOf("second"), "Second Member");
  await signIn(emailOf("owner"), "Olga Owner");
  for (const title of ["Reset my password", "Change my email"]) {
    await post(`/api/projects/${projectId}/stories`, { title, description: "As a user...", acceptanceCriteria: ["It works"] });
  }

  await signIn(emailOf("master"), "Sam Master");
  await post(`/api/projects/${projectId}/members`, { personId: ids.dev });
  await post(`/api/projects/${projectId}/members`, { personId: ids.second });
  for (const number of [1, 2]) await post(`/api/work-items/${projectKey}-${number}/story-points`, { storyPoints: 5 });
  const sprint = await post(`/api/projects/${projectId}/sprints`, { name: "Sprint 1", goal: "Let people recover accounts", startDate: "2026-03-02" });
  const sprintId = (await sprint.json()).id as number;
  await post(`/api/sprints/${sprintId}/items`, { key: `${projectKey}-1` });
  await post(`/api/work-items/${projectKey}-1/assignee`, { assigneeId: ids.dev });
  await post(`/api/work-items/${projectKey}-1/timeline`, { startDate: "2026-03-02", dueDate: "2026-03-06" });
  await post(`/api/sprints/${sprintId}/start`, {});
  return { projectId, ids, emailOf, signIn };
}

test("the Scrum Master adds a Ready item to the running Sprint and takes it out again", async ({ page, baseURL }) => {
  const { projectId } = await givenActiveSprint(page, baseURL!, "CHA");

  await page.goto(`/projects/${projectId}/sprints`);
  const items = page.getByRole("list", { name: "Items in Sprint 1", exact: true });
  await expect(items).not.toContainText("CHA-2");

  await page.getByRole("button", { name: "Add item to Sprint 1" }).click();
  const panel = page.getByRole("dialog", { name: "Add a Ready item to Sprint 1" });
  await page.getByLabel("Item to add").selectOption({ label: "CHA-2 Change my email" });
  await page.getByLabel("Assignee of the new item").selectOption({ label: "Second Member" });
  await page.getByLabel("New item start date").fill("2026-03-09");
  await page.getByLabel("New item due date").fill("2026-03-20");
  await page.getByRole("button", { name: "Add to Sprint 1", exact: true }).click();
  await expect(panel.getByRole("alert")).toContainText("A Timeline must start and end inside the Sprint's dates.");

  await page.getByLabel("New item due date").fill("2026-03-13");
  await page.getByRole("button", { name: "Add to Sprint 1", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(items).toContainText("CHA-2");
  await expect(items).toContainText("Second Member");

  await page.getByRole("button", { name: "Take CHA-2 out of Sprint 1" }).click();
  await expect(items).not.toContainText("CHA-2");
  await page.getByRole("link", { name: "CHA Backlog" }).click();
  await expect(page.getByRole("list", { name: "Backlog" })).toContainText("CHA-2");

  await page.goto("/work-items/CHA-2");
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Added to the Sprint after it started" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Removed from the Sprint after it started" })).toBeVisible();
});

test("a refused Take out is explained beside its item", async ({ page, baseURL }) => {
  const { projectId, emailOf, signIn } = await givenActiveSprint(page, baseURL!, "CHC");
  await page.goto(`/projects/${projectId}/sprints`);
  const row = page.getByRole("list", { name: "Items in Sprint 1", exact: true }).getByRole("listitem").filter({ hasText: "CHC-1" });
  await expect(row).toBeVisible();

  // * The item is accepted behind the open page, so the page still offers to take it out.
  const post = (path: string, data: unknown) => page.request.post(path, { data, headers: { origin: baseURL! } });
  await signIn(emailOf("dev"), "Dev Member");
  await post("/api/work-items/CHC-1/status", { status: "in_review" });
  await signIn(emailOf("owner"), "Olga Owner");
  await post("/api/work-items/CHC-1/accept", {});
  await signIn(emailOf("master"), "Sam Master");

  await row.getByRole("button", { name: "Take CHC-1 out of Sprint 1" }).click();
  await expect(row.getByRole("alert")).toBeVisible();
});

test("the Scrum Master reassigns open work whose Assignee was deactivated", async ({ page, baseURL }) => {
  const { projectId, ids, signIn } = await givenActiveSprint(page, baseURL!, "CHB");
  await signIn(e2eFirstAdminEmail, "Ada Admin");
  await page.request.post(`/api/people/${ids.dev}/deactivate`, { data: {}, headers: { origin: baseURL! } });
  await signIn("chb.master@nak.test", "Sam Master");

  await page.goto(`/projects/${projectId}/sprints`);
  const orphaned = page.getByRole("list", { name: "Open work without an active Assignee" });
  await expect(orphaned).toContainText("CHB-1");
  await expect(orphaned).toContainText("Dev Member was deactivated");

  await page.getByRole("combobox", { name: "Reassign CHB-1" }).selectOption({ label: "Second Member" });
  await expect(page.getByRole("list", { name: "Open work without an active Assignee" })).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Items in Sprint 1", exact: true })).toContainText("Second Member");
});
