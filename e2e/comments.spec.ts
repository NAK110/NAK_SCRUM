import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenStoryAs(page: Page, baseURL: string, projectKey: string) {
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
    data: { name: "Comments", key: projectKey, productOwnerId: invited[0], scrumMasterId: invited[1] },
    headers,
  });
  await signIn(masterEmail, "Sam Master");
  await signIn(ownerEmail, "Olga Owner");
  const projectId = (await project.json()).id as number;
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Reset my password", description: "", acceptanceCriteria: [] },
    headers,
  });
  await signIn(masterEmail, "Sam Master");
  await page.request.post(`/api/work-items/${projectKey}-1/tasks`, {
    data: { title: "Write the reset email", description: "" },
    headers,
  });
  await signIn(ownerEmail, "Olga Owner");
}

test("a member comments with a mention, shows HTML as text, and marks an edit", async ({ page, baseURL }) => {
  await givenStoryAs(page, baseURL!, "CMT");
  const htmlComment = '<img src=x onerror="document.title=\'hacked\'"> <b>bold</b>';

  await page.goto("/work-items/CMT-1");
  await page.getByLabel("New comment").fill("@Sa");
  await expect(page.getByRole("option", { name: "Sam Master" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Olga Owner" })).toHaveCount(0);
  await page.getByRole("option", { name: "Sam Master" }).click();
  await page.getByLabel("New comment").pressSequentially("please look");
  await page.getByRole("button", { name: "Add comment" }).click();

  const first = page.getByRole("listitem").filter({ hasText: "@Sam Master please look" });
  await expect(first).toContainText("Olga Owner");
  await expect(first).not.toContainText("(edited)");

  await page.getByLabel("New comment").fill(htmlComment);
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText(htmlComment, { exact: true })).toBeVisible();
  await expect(page.locator("img[src='x']")).toHaveCount(0);
  await expect(page).not.toHaveTitle("hacked");

  await first.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Edit comment").fill("Updated text");
  await page.getByRole("button", { name: "Save comment" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Updated text" })).toContainText("(edited)");
});

test("a member comments on a Task from the Task page", async ({ page, baseURL }) => {
  await givenStoryAs(page, baseURL!, "CMX");

  await page.goto("/work-items/CMX-2");
  await expect(page.getByRole("heading", { name: /CMX-2/ })).toBeVisible();
  await page.getByLabel("New comment").fill("Start with the plain text version");
  await page.getByRole("button", { name: "Add comment" }).click();

  await expect(page.getByRole("listitem").filter({ hasText: "Start with the plain text version" })).toContainText(
    "Olga Owner",
  );
});
