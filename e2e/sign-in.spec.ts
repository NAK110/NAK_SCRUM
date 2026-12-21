import { expect, test } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

test("the first Administrator signs in, sees their name, and signs out", async ({ page, baseURL }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { name: "NAK Scrum" })).toBeVisible();

  const signIn = await page.request.post("/api/auth/test/sign-in", {
    data: { email: e2eFirstAdminEmail, name: "Ada Admin" },
    headers: { origin: baseURL! },
  });
  expect(signIn.ok()).toBe(true);

  await page.goto("/");
  await expect(page.getByText("Ada Admin", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});
