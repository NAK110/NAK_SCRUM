import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenProject(page: Page, baseURL: string, projectKey: string) {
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
    data: { name: "Epics and Bugs", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;
  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/projects/${projectId}/members`, { data: { personId: ids.dev }, headers });
  return { signInAs: (role: "owner" | "dev") => signIn(emailOf(role), role === "owner" ? "Olga Owner" : "Dev Member") };
}

test("a Product Owner groups a Story in an Epic and reports a Bug with a Priority", async ({ page, baseURL }) => {
  const project = await givenProject(page, baseURL!, "EPB");
  await project.signInAs("owner");

  await page.goto("/");
  await page.getByRole("link", { name: "EPB Epics and Bugs" }).click();

  await page.getByRole("button", { name: "Create Work Item" }).click();
  const dialog = page.getByRole("dialog", { name: "Create a Work Item" });
  await page.getByLabel("Type").selectOption("Epic");
  await page.getByLabel("Title").fill("Account recovery");
  await page.getByRole("button", { name: "Create Epic" }).click();
  await expect(dialog.getByRole("status")).toContainText("Created EPB-1");

  await page.getByLabel("Type").selectOption("Story");
  await page.getByLabel("Title").fill("Reset my password");
  await page.getByRole("combobox", { name: "Epic", exact: true }).selectOption({ label: "EPB-1 Account recovery" });
  await page.getByRole("button", { name: "Create Story" }).click();
  await expect(dialog.getByRole("status")).toContainText("Created EPB-2");

  await page.getByLabel("Type").selectOption("Bug");
  await page.getByLabel("Title").fill("Sign in does nothing");
  await page.getByLabel("Steps to reproduce").fill("Click Sign in on Safari");
  await page.getByLabel("Priority").selectOption("High");
  await page.getByRole("button", { name: "Report Bug" }).click();
  await expect(dialog.getByRole("status")).toContainText("Created EPB-3");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("link", { name: "EPB-1" }).click();
  await expect(page.getByRole("heading", { name: "EPB-1 Account recovery" })).toBeVisible();
  await expect(page.getByRole("link", { name: "EPB-2" })).toBeVisible();

  await page.goto("/work-items/EPB-3");
  const details = page.getByRole("complementary", { name: "Details" });
  await expect(details).toContainText("High");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Priority")).toHaveValue("high");
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Olga Owner Reported the Bug" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /Olga Owner Changed the Priority.*None.*High/ })).toBeVisible();
});

test("a Team Member reports a Bug but can't set its Priority", async ({ page, baseURL }) => {
  const project = await givenProject(page, baseURL!, "TMB");
  await project.signInAs("dev");

  await page.goto("/");
  await page.getByRole("link", { name: "TMB Epics and Bugs" }).click();

  await page.getByRole("button", { name: "Create Work Item" }).click();
  const dialog = page.getByRole("dialog", { name: "Create a Work Item" });
  await expect(page.getByLabel("Type")).toHaveCount(0);
  await expect(page.getByLabel("Priority")).toHaveCount(0);
  await page.getByLabel("Title").fill("Login button does nothing");
  await page.getByLabel("Steps to reproduce").fill("Click Sign in");
  await page.getByRole("button", { name: "Report Bug" }).click();
  await expect(dialog.getByRole("status")).toContainText("Created TMB-1");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("link", { name: "TMB-1" }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Login button does nothing");
  await expect(page.getByLabel("Priority")).toHaveCount(0);
});
