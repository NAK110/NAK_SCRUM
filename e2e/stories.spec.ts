import { expect, test } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

test("a Product Owner writes a Story, finds it by its key, and edits it", async ({ page, baseURL }) => {
  const headers = { origin: baseURL! };
  const signIn = (email: string, name: string) =>
    page.request.post("/api/auth/test/sign-in", { data: { email, name }, headers });

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const invited: number[] = [];
  for (const email of ["story.owner@nak.test", "story.master@nak.test"]) {
    const response = await page.request.post("/api/people/invitations", { data: { email }, headers });
    invited.push((await response.json()).id);
  }
  await page.request.post("/api/projects", {
    data: { name: "Stories", key: "STY", productOwnerId: invited[0], scrumMasterId: invited[1] },
    headers,
  });
  await signIn("story.owner@nak.test", "Olga Owner");

  await page.goto("/");
  await page.getByRole("link", { name: "STY Stories" }).click();
  await page.getByLabel("Title").fill("Reset my password");
  await page.getByLabel("Description").fill("As a user I want to reset my password.");
  await page.getByRole("button", { name: "Add criterion" }).click();
  await page.getByLabel("Acceptance criterion 1").fill("A reset link arrives");
  await page.getByRole("button", { name: "Add criterion" }).click();
  await page.getByLabel("Acceptance criterion 2").fill("The link works once");
  await page.getByRole("button", { name: "Create Story" }).click();
  await expect(page.getByRole("link", { name: "STY-1" })).toBeVisible();

  await page.goto("/");
  await page.getByLabel("Work Item key").fill("sty-1");
  await page.getByRole("button", { name: "Find" }).click();
  await expect(page.getByRole("heading", { name: "STY-1 Reset my password" })).toBeVisible();

  await page.getByRole("button", { name: "Move criterion 2 up" }).click();
  await page.getByLabel("Title").fill("Reset a forgotten password");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("heading", { name: "STY-1 Reset a forgotten password" })).toBeVisible();
  await expect(page.getByLabel("Acceptance criterion 1")).toHaveValue("The link works once");
  await expect(page.getByRole("row", { name: /Olga Owner Changed the title Reset my password/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Olga Owner Created the Story/ })).toBeVisible();
});
