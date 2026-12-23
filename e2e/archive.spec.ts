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
    data: { name: "Archiving", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;
  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/projects/${projectId}/members`, { data: { personId: ids.dev }, headers });
  return { signInAs: (role: "owner" | "dev") => signIn(emailOf(role), role === "owner" ? "Olga Owner" : "Dev Member") };
}

test("a Product Owner archives a Story by mistake, and it leaves the Backlog but still opens", async ({ page, baseURL }) => {
  const project = await givenProject(page, baseURL!, "ARC");
  await project.signInAs("owner");

  await page.goto("/");
  await page.getByRole("link", { name: "ARC Archiving" }).click();
  await page.getByRole("button", { name: "Create Work Item" }).click();
  const dialog = page.getByRole("dialog", { name: "Create a Work Item" });
  await page.getByLabel("Type").selectOption("Story");
  await page.getByLabel("Title").fill("Created by mistake");
  await page.getByRole("button", { name: "Create Story" }).click();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", { name: "ARC-1" }).click();

  await page.getByRole("button", { name: "Archive Story" }).click();
  await page.getByRole("button", { name: "Confirm archive" }).click();
  await expect(page.getByText("This item was archived.")).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Archive Story" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Olga Owner Archived the Story" })).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "ARC Archiving" }).click();
  await expect(page.getByRole("link", { name: "ARC-1" })).toHaveCount(0);

  await page.goto("/work-items/ARC-1");
  await expect(page.getByText("This item was archived.")).toBeVisible();
});

test("a Team Member sees no Archive button", async ({ page, baseURL }) => {
  const project = await givenProject(page, baseURL!, "ARD");
  await project.signInAs("dev");

  await page.goto("/");
  await page.getByRole("link", { name: "ARD Archiving" }).click();
  await page.getByRole("button", { name: "Create Work Item" }).click();
  const dialog = page.getByRole("dialog", { name: "Create a Work Item" });
  await page.getByLabel("Title").fill("Login button does nothing");
  await page.getByLabel("Steps to reproduce").fill("Click Sign in");
  await page.getByRole("button", { name: "Report Bug" }).click();
  await expect(dialog.getByRole("status")).toContainText("Created ARD-1");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("link", { name: "ARD-1" }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();

  await expect(page.getByLabel("Title")).toHaveValue("Login button does nothing");
  await expect(page.getByRole("button", { name: /^Archive/ })).toHaveCount(0);
});
