import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenBacklog(page: Page, baseURL: string, projectKey: string) {
  const headers = { origin: baseURL };
  const signIn = (email: string, name: string) =>
    page.request.post("/api/auth/test/sign-in", { data: { email, name }, headers });
  const emailOf = (role: string) => `${projectKey.toLowerCase()}.${role}@nak.test`;

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const ids: Record<string, number> = {};
  for (const role of ["owner", "master"]) {
    const response = await page.request.post("/api/people/invitations", { data: { email: emailOf(role) }, headers });
    ids[role] = (await response.json()).id;
  }
  const project = await page.request.post("/api/projects", {
    data: { name: "Backlog planning", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;

  await signIn(emailOf("owner"), "Olga Owner");
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] },
    headers,
  });
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Change my email", description: "", acceptanceCriteria: [] },
    headers,
  });
  await page.request.post(`/api/projects/${projectId}/bugs`, {
    data: { title: "Sign in does nothing", description: "", stepsToReproduce: "Click Sign in" },
    headers,
  });
  return { signInAs: (role: "owner" | "master") => signIn(emailOf(role), role === "owner" ? "Olga Owner" : "Sam Master") };
}

test("the Scrum Master estimates a Story until it is Ready, and the Backlog filters by Ready", async ({ page, baseURL }) => {
  const project = await givenBacklog(page, baseURL!, "BKR");
  await project.signInAs("master");

  await page.goto("/work-items/BKR-1");
  await expect(page.getByText("Needs Story Points.")).toBeVisible();
  await page.getByLabel("Story Points").selectOption("5");
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();
  await expect(page.getByRole("row", { name: /Sam Master Changed the Story Points None 5/ })).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "BKR Backlog planning" }).click();
  const rows = page.getByRole("list", { name: "Backlog" }).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText("Needs a description, an acceptance criterion, Story Points");

  await page.getByLabel("Readiness").selectOption("true");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("BKR-1");

  await page.getByLabel("Readiness").selectOption("");
  await page.getByLabel("Show").selectOption("bug");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("BKR-3");
});

test("a person searches the Backlog by title or key, and clearing the search restores the list", async ({ page, baseURL }) => {
  const project = await givenBacklog(page, baseURL!, "BKS");
  await project.signInAs("owner");

  await page.goto("/");
  await page.getByRole("link", { name: "BKS Backlog planning" }).click();
  const rows = page.getByRole("list", { name: "Backlog" }).getByRole("listitem");
  const search = page.getByLabel("Search");
  await search.pressSequentially("EMAIL");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("BKS-2");
  await expect(page.getByRole("button", { name: /Move BKS-/ })).toHaveCount(0);
  await expect(page.getByText("Clear the search and filters to change the order of the Backlog.")).toBeVisible();

  await search.fill("bks-3");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Sign in does nothing");

  await search.fill("zzz");
  await expect(page.getByText("No Story or Bug matches the search and filters.")).toBeVisible();

  await search.fill("");
  await expect(rows).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Move BKS-3 up" })).toBeVisible();
});

test("the Product Owner ranks the Backlog with the keyboard and a Team Member sees the same order", async ({ page, baseURL }) => {
  const project = await givenBacklog(page, baseURL!, "BKO");
  await project.signInAs("owner");

  await page.goto("/");
  await page.getByRole("link", { name: "BKO Backlog planning" }).click();
  const rows = page.getByRole("list", { name: "Backlog" }).getByRole("listitem");
  await page.getByRole("button", { name: "Move BKO-3 up" }).focus();
  await page.keyboard.press("Enter");
  await expect(rows.nth(1)).toContainText("BKO-3");
  await page.getByRole("button", { name: "Move BKO-3 up" }).press("Enter");
  await expect(rows.first()).toContainText("BKO-3");

  await project.signInAs("master");
  await page.reload();
  await expect(rows.first()).toContainText("BKO-3");
  await expect(page.getByRole("button", { name: /Move BKO-/ })).toHaveCount(0);
});
