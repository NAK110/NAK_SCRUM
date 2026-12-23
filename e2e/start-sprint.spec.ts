import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenPlannedSprint(page: Page, baseURL: string, projectKey: string) {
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
    data: { name: "Start a Sprint", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;

  await signIn(emailOf("dev"), "Dev Member");
  await signIn(emailOf("owner"), "Olga Owner");
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] },
    headers,
  });

  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/projects/${projectId}/members`, { data: { personId: ids.dev }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/story-points`, { data: { storyPoints: 5 }, headers });
  const sprint = await page.request.post(`/api/projects/${projectId}/sprints`, {
    data: { name: "Sprint 1", goal: "Let people recover accounts", startDate: "2026-03-02" },
    headers,
  });
  await page.request.post(`/api/sprints/${(await sprint.json()).id}/items`, { data: { key: `${projectKey}-1` }, headers });
  return projectId;
}

test("the Scrum Master assigns a Story, sets its Timeline, and starts the Sprint", async ({ page, baseURL }) => {
  const projectId = await givenPlannedSprint(page, baseURL!, "STR");

  await page.goto(`/projects/${projectId}/sprints`);
  await page.getByRole("button", { name: "Start Sprint 1" }).click();
  await expect(page.getByRole("alert")).toContainText("STR-1 (no Assignee and no Timeline)");

  await page.goto("/work-items/STR-1");
  await page.getByRole("combobox", { name: /Assignee/ }).selectOption({ label: "Dev Member" });
  await expect(page.getByRole("combobox", { name: /Assignee/ })).toHaveValue(/\d+/);

  await page.getByLabel("Timeline start date").fill("2026-02-20");
  await page.getByLabel("Timeline due date").fill("2026-03-06");
  await page.getByRole("button", { name: "Save Timeline" }).click();
  await expect(page.getByRole("alert")).toContainText("A Timeline must start and end inside the Sprint's dates.");

  await page.getByLabel("Timeline start date").fill("2026-03-02");
  await page.getByRole("button", { name: "Save Timeline" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Changed the Timeline" })).toContainText("2026-03-02 to 2026-03-06");

  await page.request.post(`/api/projects/${projectId}/sprints`, {
    data: { name: "Sprint 0", goal: "Tidy up first", startDate: "2026-02-02" },
    headers: { origin: baseURL! },
  });
  await page.goto(`/projects/${projectId}/sprints`);
  await expect(page.getByRole("list", { name: "Items in Sprint 1", exact: true })).toContainText("Dev Member");
  const cards = page.getByRole("main").getByRole("region");
  await expect(cards.first()).toHaveAccessibleName("Sprint 0");

  await page.getByRole("button", { name: "Edit Sprint 1" }).click();
  const edit = page.getByRole("dialog", { name: "Edit Sprint 1" });
  await edit.getByLabel("Start date").fill("2026-03-09");
  await edit.getByRole("button", { name: "Save Sprint" }).click();
  await expect(edit.getByRole("alert")).toContainText("These dates would leave a Timeline outside the Sprint.");
  await edit.getByRole("button", { name: "Close" }).click();
  await expect(edit).toHaveCount(0);
  await page.getByRole("button", { name: "Start Sprint 1" }).click();
  await expect(page.getByText("Active", { exact: true })).toBeVisible();
  await expect(cards.first()).toHaveAccessibleName("Sprint 1");
  await expect(page.getByRole("button", { name: "Start Sprint 1" })).toHaveCount(0);
});

test("a Team Member sees the Assignee and Timeline but can't change them", async ({ page, baseURL }) => {
  await givenPlannedSprint(page, baseURL!, "STT");
  await page.request.post("/api/auth/test/sign-in", {
    data: { email: "stt.dev@nak.test", name: "Dev Member" },
    headers: { origin: baseURL! },
  });

  await page.goto("/work-items/STT-1");

  const details = page.getByRole("complementary", { name: "Details" });
  await expect(details.getByText("Not assigned")).toBeVisible();
  await expect(details.getByText("Not set")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save Timeline" })).toHaveCount(0);
});
