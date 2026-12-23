import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenStoryWritten(page: Page, baseURL: string, projectKey: string) {
  const headers = { origin: baseURL };
  const signIn = (email: string, name: string) =>
    page.request.post("/api/auth/test/sign-in", { data: { email, name }, headers });
  const ownerEmail = `${projectKey.toLowerCase()}.owner@nak.test`;
  const masterEmail = `${projectKey.toLowerCase()}.master@nak.test`;

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const invited: number[] = [];
  for (const email of [ownerEmail, masterEmail]) {
    const response = await page.request.post("/api/people/invitations", { data: { email }, headers });
    invited.push((await response.json()).id);
  }
  const project = await page.request.post("/api/projects", {
    data: { name: "Tasks", key: projectKey, productOwnerId: invited[0], scrumMasterId: invited[1] },
    headers,
  });
  await signIn(masterEmail, "Sam Master");
  await signIn(ownerEmail, "Olga Owner");
  const { id } = await project.json();
  await page.request.post(`/api/projects/${id}/stories`, {
    data: { title: "Reset my password", description: "", acceptanceCriteria: [] },
    headers,
  });
  return { signInAsMaster: () => signIn(masterEmail, "Sam Master") };
}

test("a Scrum Master splits a Story into Tasks and edits one, while the Product Owner can only read them", async ({
  page,
  baseURL,
}) => {
  const { signInAsMaster } = await givenStoryWritten(page, baseURL!, "TSK");

  await page.goto("/work-items/TSK-1");
  await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible();
  await expect(page.getByLabel("Task name")).toHaveCount(0);

  await signInAsMaster();
  await page.goto("/work-items/TSK-1");
  await page.getByLabel("Task name").fill("Write the reset email");
  await page.getByLabel("Task details").fill("Plain text first.");
  await page.getByRole("button", { name: "Add Task" }).click();

  const taskList = page.getByRole("region", { name: "Tasks" });
  await expect(taskList.getByRole("link", { name: "TSK-2" })).toBeVisible();
  await expect(taskList).toContainText("Write the reset email");
  await expect(taskList.getByRole("heading")).toHaveText("Tasks 0 of 1 done");

  await taskList.getByRole("link", { name: "TSK-2" }).click();
  await expect(page.getByRole("heading", { name: "TSK-2 Write the reset email" })).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Task name").fill("Write the reset message");
  await page.getByRole("button", { name: "Save Task" }).click();

  await expect(page.getByRole("heading", { name: "TSK-2 Write the reset message" })).toBeVisible();
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("tabpanel", { name: "History" })).toContainText("Times are in Phnom Penh time.");
  await expect(page.getByRole("listitem").filter({ hasText: /Sam Master Changed the title.*Write the reset email/ })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /Sam Master Created the Task/ })).toBeVisible();

  await page.getByRole("link", { name: "TSK-1" }).click();
  await expect(page.getByRole("region", { name: "Tasks" })).toContainText("Write the reset message");
});
