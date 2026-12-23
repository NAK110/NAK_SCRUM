import { expect, type Locator, type Page } from "@playwright/test";

export async function moveTo(page: Page, key: string, status: string) {
  await page.getByRole("button", { name: `Actions for ${key}` }).click();
  await page.getByRole("menuitem", { name: `Move to ${status}` }).click();
}

// * dnd-kit starts a drag on the first pointer move and finds the target on the later ones, so Playwright's one-step dragTo drops on nothing.
export async function drag(page: Page, from: Locator, to: Locator) {
  await from.hover();
  await page.mouse.down();
  const box = (await to.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
}

export async function createSprint(page: Page, name: string, goal: string, startDate: string) {
  await page.getByRole("button", { name: "New Sprint" }).click();
  const panel = page.getByRole("dialog", { name: "New Sprint" });
  await panel.getByLabel("Sprint name").fill(name);
  await panel.getByLabel("Sprint goal").fill(goal);
  await panel.getByLabel("Start date").fill(startDate);
  await panel.getByRole("button", { name: "Create Sprint" }).click();
  await expect(panel).toHaveCount(0);
}
