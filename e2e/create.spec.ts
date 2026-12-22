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
    data: { name: "Create anywhere", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;
  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/projects/${projectId}/members`, { data: { personId: ids.dev }, headers });
  return { signInAs: (role: "owner" | "dev") => signIn(emailOf(role), role === "owner" ? "Olga Owner" : "Dev Member") };
}

test("a Product Owner creates a Story from a page outside the Project and opens it", async ({ page, baseURL }) => {
  const project = await givenProject(page, baseURL!, "CRA");
  await project.signInAs("owner");

  await page.goto("/my-work");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create a Work Item" });
  await dialog.getByLabel("Title").fill("Reset my password");
  await dialog.getByRole("button", { name: "Create Story" }).click();
  await expect(dialog.getByRole("status")).toContainText("Created CRA-1");
  await expect(dialog.getByLabel("Title")).toHaveValue("");

  await dialog.getByRole("link", { name: "CRA-1" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "CRA-1 Reset my password" })).toBeVisible();
});

test("a Team Member can only report a Bug from the Create button", async ({ page, baseURL }) => {
  const project = await givenProject(page, baseURL!, "CRB");
  await project.signInAs("dev");

  await page.goto("/");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Create a Work Item" });
  await expect(dialog.getByRole("button", { name: "Report Bug" })).toBeVisible();
  await expect(dialog.getByLabel("Type")).toHaveCount(0);
  await expect(dialog.getByLabel("Priority")).toHaveCount(0);
});
