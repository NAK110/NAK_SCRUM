import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function setUp(page: Page, baseURL: string, key: string) {
  const headers = { origin: baseURL };
  const post = async (path: string, data: unknown) => {
    const response = await page.request.post(path, { data, headers });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return response.json();
  };
  const signIn = (email: string, name: string) => post("/api/auth/test/sign-in", { email, name });
  const emailOf = (who: string) => `${key.toLowerCase()}.${who}@nak.test`;

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const ids: Record<string, number> = {};
  for (const who of ["owner", "master", "dev", "spare"]) {
    ids[who] = (await post("/api/people/invitations", { email: emailOf(who) })).id;
  }
  const projectId = (await post("/api/projects", { name: `${key} crew`, key, productOwnerId: ids.owner, scrumMasterId: ids.master })).id as number;
  return { post, signIn, emailOf, ids, projectId };
}

const memberRow = (page: Page, email: string) => page.getByRole("list", { name: "Members" }).getByRole("listitem").filter({ hasText: email });
const choice = (email: string) => ({ label: `${email} (${email})` });

test("a Scrum Master adds a Team Member at the foot of the list and removes them from their row", async ({ page, baseURL }) => {
  const { signIn, emailOf, projectId } = await setUp(page, baseURL!, "MEM");
  await signIn(emailOf("master"), "Sam Master");
  await page.goto(`/projects/${projectId}/members`);

  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();
  await expect(memberRow(page, emailOf("owner"))).toContainText("Product Owner");
  await expect(memberRow(page, emailOf("master"))).toContainText("Scrum Master");
  await expect(page.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Replace a role" })).toHaveCount(0);

  await page.getByRole("combobox", { name: "Add a Team Member" }).selectOption(choice(emailOf("dev")));
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(memberRow(page, emailOf("dev"))).toContainText("Team Member");

  await page.getByRole("button", { name: `Remove ${emailOf("dev")}` }).click();
  await expect(memberRow(page, emailOf("dev"))).toHaveCount(0);
});

test("a refused add or remove is explained beside the form or row that caused it", async ({ page, baseURL }) => {
  const { post, signIn, emailOf, ids, projectId } = await setUp(page, baseURL!, "REF");
  await signIn(emailOf("master"), "Sam Master");
  await post(`/api/projects/${projectId}/members`, { personId: ids.dev });
  await page.goto(`/projects/${projectId}/members`);
  await expect(memberRow(page, emailOf("dev"))).toBeVisible();

  await post(`/api/projects/${projectId}/members`, { personId: ids.spare });
  const addForm = page.getByRole("form", { name: "Add a Team Member" });
  await addForm.getByRole("combobox").selectOption(choice(emailOf("spare")));
  await addForm.getByRole("button", { name: "Add" }).click();
  await expect(addForm.getByRole("alert")).toHaveText("That person is already in this Project.");

  await post(`/api/projects/${projectId}/members/remove`, { personId: ids.dev });
  await page.getByRole("button", { name: `Remove ${emailOf("dev")}` }).click();
  await expect(memberRow(page, emailOf("dev")).getByRole("alert")).toBeVisible();
});

test("an Administrator replaces the Product Owner and Scrum Master from a side panel", async ({ page, baseURL }) => {
  const { post, emailOf, ids, projectId } = await setUp(page, baseURL!, "ADM");
  await page.goto(`/projects/${projectId}/members`);
  await expect(memberRow(page, emailOf("owner"))).toContainText("Product Owner");
  await expect(page.getByRole("combobox")).toHaveCount(0);

  const panel = page.getByRole("dialog", { name: "Replace a role" });
  await page.getByRole("button", { name: "Replace a role" }).click();
  await panel.getByRole("combobox", { name: "New Product Owner" }).selectOption(choice(emailOf("dev")));

  await post(`/api/projects/${projectId}/scrum-master`, { personId: ids.dev });
  await panel.getByRole("button", { name: "Replace Product Owner" }).click();
  await expect(panel.getByRole("alert")).toHaveText("That person is already the Product Owner or Scrum Master of this Project.");

  await panel.getByRole("combobox", { name: "New Product Owner" }).selectOption(choice(emailOf("spare")));
  await panel.getByRole("button", { name: "Replace Product Owner" }).click();
  await expect(panel).toHaveCount(0);
  await expect(memberRow(page, emailOf("spare"))).toContainText("Product Owner");
  await expect(memberRow(page, emailOf("owner"))).toContainText("Team Member");

  await page.getByRole("button", { name: "Replace a role" }).click();
  await panel.getByRole("combobox", { name: "New Scrum Master" }).selectOption(choice(emailOf("owner")));
  await panel.getByRole("button", { name: "Replace Scrum Master" }).click();
  await expect(panel).toHaveCount(0);
  await expect(memberRow(page, emailOf("owner"))).toContainText("Scrum Master");
});
