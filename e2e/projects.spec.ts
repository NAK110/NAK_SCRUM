import { expect, test } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

test("an Administrator creates a Project and sees its members", async ({ page, baseURL }) => {
  const headers = { origin: baseURL! };
  await page.request.post("/api/auth/test/sign-in", {
    data: { email: e2eFirstAdminEmail, name: "Ada Admin" },
    headers,
  });
  for (const email of ["olga@nak.test", "sam@nak.test"]) {
    await page.request.post("/api/people/invitations", { data: { email }, headers });
  }

  await page.goto("/");
  await page.getByRole("button", { name: "New Project" }).click();
  await page.getByLabel("Project name").fill("Nak Scrum");
  await page.getByLabel("Project key").fill("E2E");
  await page.getByLabel("Product Owner").selectOption({ label: "olga@nak.test (olga@nak.test)" });
  await page.getByLabel("Scrum Master").selectOption({ label: "sam@nak.test (sam@nak.test)" });
  await page.getByRole("button", { name: "Create Project" }).click();

  await page.getByRole("link", { name: "E2E Nak Scrum" }).click();
  await page.getByRole("link", { name: "E2E Members" }).click();
  await expect(page.getByText("Sprints last 14 days.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "olga@nak.test" })).toContainText("Product Owner");
  await expect(page.getByRole("listitem").filter({ hasText: "sam@nak.test" })).toContainText("Scrum Master");
});
