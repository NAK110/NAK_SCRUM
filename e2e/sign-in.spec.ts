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

test("a refused person reads the reason on the sign-in card, with development sign-in where it is turned on", async ({ page }) => {
  await page.goto("/sign-in?error=NotInvited");
  const main = page.getByRole("main");
  await expect(main.getByText("Sign in with the Google account you were invited with.")).toBeVisible();
  await expect(main.getByRole("alert")).toHaveText("This Google account has not been invited. Ask an Administrator to invite you.");
  await expect(main.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Development sign-in" })).toBeVisible();
});

test("development sign-in is not offered where it is turned off", async ({ page }) => {
  // * The test server always has it on, so the answer that turns it off is stubbed.
  await page.route("**/api/config", (route) => route.fulfill({ json: { appName: "NAK Scrum", testSignIn: false } }));
  await page.goto("/sign-in");
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Development sign-in" })).toHaveCount(0);
});
