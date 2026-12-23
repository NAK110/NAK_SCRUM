import { expect, test } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

test("a member sees the Burndown of the active Sprint and can read its values", async ({ page, baseURL }) => {
  const headers = { origin: baseURL! };
  const signIn = (email: string, name: string) =>
    page.request.post("/api/auth/test/sign-in", { data: { email, name }, headers });
  const emailOf = (role: string) => `brn.${role}@nak.test`;

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const ids: Record<string, number> = {};
  for (const role of ["owner", "master", "dev"]) {
    const response = await page.request.post("/api/people/invitations", { data: { email: emailOf(role) }, headers });
    ids[role] = (await response.json()).id;
  }
  const project = await page.request.post("/api/projects", {
    data: { name: "Burndown", key: "BRN", productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;

  await signIn(emailOf("dev"), "Dev Member");
  await signIn(emailOf("owner"), "Olga Owner");
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] },
    headers,
  });

  // * The API reads the real clock, so the Sprint starts on today's date in Phnom Penh.
  const today = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/projects/${projectId}/members`, { data: { personId: ids.dev }, headers });
  await page.request.post("/api/work-items/BRN-1/story-points", { data: { storyPoints: 5 }, headers });
  const sprint = await page.request.post(`/api/projects/${projectId}/sprints`, {
    data: { name: "Sprint 1", goal: "Let people recover accounts", startDate: today },
    headers,
  });
  const sprintId = (await sprint.json()).id as number;
  await page.request.post(`/api/sprints/${sprintId}/items`, { data: { key: "BRN-1" }, headers });
  await page.request.post("/api/work-items/BRN-1/assignee", { data: { assigneeId: ids.dev }, headers });
  await page.request.post("/api/work-items/BRN-1/timeline", { data: { startDate: today, dueDate: today }, headers });
  await page.request.post(`/api/sprints/${sprintId}/start`, { data: {}, headers });

  await signIn(emailOf("dev"), "Dev Member");
  await page.goto(`/projects/${projectId}/sprints`);

  const active = page.getByRole("region", { name: "Sprint 1" });
  await expect(active).toContainText("14 days left");
  await expect(active).toContainText("0 of 5 points accepted");
  await expect(active).toContainText("Let people recover accounts");
  await expect(page.getByRole("button", { name: "New Sprint" })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Burndown chart of Sprint 1" })).toBeVisible();
  await page.getByText("Burndown values").click();
  const values = page.getByRole("table", { name: "Burndown of Sprint 1" });
  await expect(values.getByRole("row", { name: today })).toHaveText(`${today}55`);
});
