import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function openPeople(page: Page, baseURL: string) {
  await page.request.post("/api/auth/test/sign-in", {
    data: { email: e2eFirstAdminEmail, name: "Ada Admin" },
    headers: { origin: baseURL },
  });
  await page.goto("/people");
}

const rowOf = (page: Page, text: string) => page.getByRole("list", { name: "People" }).getByRole("listitem").filter({ hasText: text });

async function choose(page: Page, name: string, action: string) {
  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

async function invite(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Invite", exact: true }).click();
}

test("an Administrator changes each person's access from the row's menu", async ({ page, baseURL }) => {
  const email = "people.nika@nak.test";
  await openPeople(page, baseURL!);

  await invite(page, email);
  const row = rowOf(page, email);
  await expect(row.getByText("Invited", { exact: true })).toBeVisible();
  await choose(page, email, "Cancel invitation");
  await expect(row.getByText("Invitation cancelled", { exact: true })).toBeVisible();
  await choose(page, email, "Invite again");
  await expect(row.getByText("Invited", { exact: true })).toBeVisible();

  await page.request.post("/api/auth/test/sign-in", { data: { email, name: "Nika Chan" }, headers: { origin: baseURL! } });
  await openPeople(page, baseURL!);
  await expect(row.getByText("Active", { exact: true })).toBeVisible();
  await choose(page, "Nika Chan", "Make Administrator");
  await expect(row.getByText("Administrator", { exact: true })).toBeVisible();
  await choose(page, "Nika Chan", "Remove Administrator");
  await expect(row.getByText("Administrator", { exact: true })).toHaveCount(0);
  await choose(page, "Nika Chan", "Deactivate");
  await expect(row.getByText("Deactivated", { exact: true })).toBeVisible();
  await choose(page, "Nika Chan", "Reactivate");
  await expect(row.getByText("Active", { exact: true })).toBeVisible();
});

test("an Administrator copies the sign-in link", async ({ page, context, baseURL }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openPeople(page, baseURL!);

  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("status")).toHaveText("Link copied.");
  expect(await page.evaluate("navigator.clipboard.readText()")).toBe(baseURL);

  // * A browser gives a page served over plain http no clipboard.
  await page.evaluate("Object.defineProperty(navigator, 'clipboard', { value: undefined })");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("status")).toHaveText("The link couldn't be copied. Select it and copy it yourself.");
});

test("a refusal appears beside the action that caused it", async ({ page, baseURL }) => {
  await openPeople(page, baseURL!);
  const own = rowOf(page, e2eFirstAdminEmail);

  await choose(page, "Ada Admin", "Deactivate myself");
  await expect(own.getByRole("alert")).toContainText("at least one active Administrator");

  await invite(page, e2eFirstAdminEmail);
  await expect(page.getByRole("form", { name: "Invite a person" }).getByRole("alert")).toContainText("already has access");
  await expect(own.getByRole("alert")).toHaveCount(0);
});
