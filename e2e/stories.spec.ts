import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenProjectOwnedBy(page: Page, baseURL: string, projectKey: string) {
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
    data: { name: "Stories", key: projectKey, productOwnerId: invited[0], scrumMasterId: invited[1] },
    headers,
  });
  await signIn(ownerEmail, "Olga Owner");
  return { projectId: (await project.json()).id as number, headers };
}

test("a Product Owner writes a Story, finds it by its key, and edits it", async ({ page, baseURL }) => {
  await givenProjectOwnedBy(page, baseURL!, "STY");

  await page.goto("/");
  await page.getByRole("link", { name: "STY Stories" }).click();
  await page.getByRole("button", { name: "Create Work Item" }).click();
  const dialog = page.getByRole("dialog", { name: "Create a Work Item" });
  await page.getByLabel("Title").fill("Reset my password");
  await page.getByLabel("Description").fill("As a user I want to reset my password.");
  await page.getByRole("button", { name: "Add criterion" }).click();
  await page.getByLabel("Acceptance criterion 1").fill("A reset link arrives");
  await page.getByRole("button", { name: "Add criterion" }).click();
  await page.getByLabel("Acceptance criterion 2").fill("The link works once");
  await page.getByRole("button", { name: "Create Story" }).click();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("link", { name: "STY-1" })).toBeVisible();

  await page.goto("/");
  await page.getByLabel("Work Item key").fill("sty-1");
  await page.getByRole("button", { name: "Find" }).click();
  await expect(page.getByRole("heading", { name: "STY-1 Reset my password" })).toBeVisible();

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("button", { name: "Move criterion 2 up" }).click();
  await page.getByLabel("Title").fill("Reset a forgotten password");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("heading", { name: "STY-1 Reset a forgotten password" })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("listitem").first()).toContainText("The link works once");
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: /Olga Owner Changed the title.*Reset my password/ })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Olga Owner Created the Story" })).toBeVisible();
});

test("typing a key that no Work Item has says so in the find box", async ({ page, baseURL }) => {
  await givenProjectOwnedBy(page, baseURL!, "FND");

  await page.goto("/");
  await page.getByLabel("Work Item key").fill("FND-99");
  await page.getByRole("button", { name: "Find" }).click();

  await expect(page.getByRole("alert")).toContainText("does not exist");
  await expect(page).toHaveURL(/\/$/);
});

test("a refused save shows the newer version and keeps what the person typed", async ({ page, baseURL }) => {
  const { projectId, headers } = await givenProjectOwnedBy(page, baseURL!, "CLH");
  const content = { title: "Original", description: "", acceptanceCriteria: [] };
  await page.request.post(`/api/projects/${projectId}/stories`, { data: content, headers });

  await page.goto("/work-items/CLH-1");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Original");
  await page.getByLabel("Title").fill("My title");
  await page.request.post("/api/work-items/CLH-1/edit", {
    data: { ...content, title: "Their title", version: 1 },
    headers,
  });
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("alert")).toContainText("Someone else changed this item first");
  await expect(page.getByRole("heading", { name: "CLH-1 Their title" })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Their title");
  await expect(page.getByRole("region", { name: "Your changes that were not saved" })).toContainText("My title");
});

test("coming back to the window keeps what the person typed, even when someone else saved meanwhile", async ({ page, baseURL }) => {
  const { projectId, headers } = await givenProjectOwnedBy(page, baseURL!, "FCS");
  const content = { title: "Original", description: "", acceptanceCriteria: [] };
  await page.request.post(`/api/projects/${projectId}/stories`, { data: content, headers });

  await page.goto("/work-items/FCS-1");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Original");
  await page.getByLabel("Title").fill("My title");
  await page.request.post("/api/work-items/FCS-1/edit", {
    data: { ...content, title: "Their title", version: 1 },
    headers,
  });
  await page.evaluate('window.dispatchEvent(new Event("visibilitychange"))');
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("alert")).toContainText("Someone else changed this item first");
  await expect(page.getByLabel("Title")).toHaveValue("Their title");
});

test("the details of a Work Item come after its main column, both on screen and in Tab order", async ({ page, baseURL }) => {
  const { projectId, headers } = await givenProjectOwnedBy(page, baseURL!, "NRW");
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Original", description: "", acceptanceCriteria: [] },
    headers,
  });
  // * Only the Scrum Master gets a control in the details, so Tab has somewhere to land there.
  await page.request.post("/api/auth/test/sign-in", { data: { email: "nrw.master@nak.test", name: "Sam Master" }, headers });
  await page.goto("/work-items/NRW-1");

  const comment = page.getByLabel("New comment");
  const storyPoints = page.getByRole("combobox", { name: "Story Points" });
  for (const width of [500, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await comment.focus();
    for (let presses = 0; presses < 20 && (await storyPoints.and(page.locator(":focus")).count()) === 0; presses++) {
      await page.keyboard.press("Tab");
    }
    await expect(storyPoints).toBeFocused();

    const main = (await comment.boundingBox())!;
    const details = (await page.getByRole("complementary", { name: "Details" }).boundingBox())!;
    if (width === 500) expect(details.y).toBeGreaterThan(main.y + main.height);
    else expect(details.x).toBeGreaterThan(main.x + main.width);
  }
});

test("a Work Item opens for reading under its breadcrumb, and Cancel leaves it unchanged", async ({ page, baseURL }) => {
  const { projectId, headers } = await givenProjectOwnedBy(page, baseURL!, "RDG");
  await page.request.post(`/api/projects/${projectId}/epics`, { data: { title: "Accounts", description: "" }, headers });
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Reset my password", description: "I forgot it.", acceptanceCriteria: ["A reset link arrives"], epicKey: "RDG-1" },
    headers,
  });

  await page.goto("/work-items/RDG-2");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "RDG-2 Reset my password" })).toBeVisible();
  await expect(main.getByRole("link", { name: "RDG-1 Accounts" })).toBeVisible();
  await expect(main.getByText("RDG Stories")).toBeVisible();
  await expect(main.getByRole("paragraph").filter({ hasText: "I forgot it." })).toBeVisible();
  await expect(main.getByRole("listitem").filter({ hasText: "A reset link arrives" })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveCount(0);

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Title").fill("Something else");
  await page.getByRole("button", { name: "Cancel" }).click();

  await expect(page.getByLabel("Title")).toHaveCount(0);
  await expect(main.getByRole("heading", { level: 1, name: "RDG-2 Reset my password" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toBeFocused();
});
