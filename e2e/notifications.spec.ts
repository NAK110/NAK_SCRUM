import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

async function givenActiveSprint(page: Page, baseURL: string, projectKey: string) {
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
    data: { name: "Alerts", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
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
  const sprintId = (await sprint.json()).id as number;
  await page.request.post(`/api/sprints/${sprintId}/items`, { data: { key: `${projectKey}-1` }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/assignee`, { data: { assigneeId: ids.dev }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/timeline`, { data: { startDate: "2026-03-02", dueDate: "2026-03-06" }, headers });
  await page.request.post(`/api/sprints/${sprintId}/start`, { data: {}, headers });
  return { projectId, ids, signIn, emailOf };
}

test("an Assignee sees an unread count, opens the item from a notification, and it becomes read", async ({ page, baseURL }) => {
  const { signIn, emailOf } = await givenActiveSprint(page, baseURL!, "NTF");
  await signIn(emailOf("dev"), "Dev Member");

  await page.goto("/");
  await expect(page.getByRole("link", { name: /Notifications/ })).toContainText("1");

  await page.getByRole("link", { name: /Notifications/ }).click();
  await expect(page.getByRole("button", { name: "Unread 1" })).toBeVisible();
  await page.getByRole("link", { name: "Sam Master assigned NTF-1 to you." }).click();
  await expect(page).toHaveURL(/\/work-items\/NTF-1$/);
  await expect(page.getByRole("heading", { name: /Reset my password/ })).toBeVisible();

  await page.goto("/notifications");
  await page.getByRole("button", { name: "Unread 0" }).click();
  await expect(page.getByText("You have no unread notifications.")).toBeVisible();
});

test("the Scrum Master is told an item is Blocked and marks all notifications as read", async ({ page, baseURL }) => {
  const { signIn, emailOf } = await givenActiveSprint(page, baseURL!, "NTG");
  await signIn(emailOf("dev"), "Dev Member");
  await page.request.post("/api/work-items/NTG-1/blocked", { data: { reason: "No access" }, headers: { origin: baseURL! } });

  await signIn(emailOf("master"), "Sam Master");
  await page.goto("/notifications");
  await expect(page.getByText("Dev Member marked NTG-1 as Blocked.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Unread 1" })).toBeVisible();

  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Unread 0" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Notifications" })).not.toContainText("1");
});

test("a person sees only their own notifications", async ({ page, baseURL }) => {
  const { signIn, emailOf } = await givenActiveSprint(page, baseURL!, "NTH");
  await signIn(emailOf("owner"), "Olga Owner");

  await page.goto("/notifications");
  await expect(page.getByText("Nothing has happened yet.")).toBeVisible();
});

test("the Unread filter lists only unread notifications, and marking one as read takes it off the list", async ({ page, baseURL }) => {
  const { ids, signIn, emailOf } = await givenActiveSprint(page, baseURL!, "NTI");
  await signIn(emailOf("master"), "Sam Master");
  await page.request.post("/api/work-items/NTI-1/comments", { data: { body: "Can you start?", mentionIds: [ids.dev] }, headers: { origin: baseURL! } });

  await signIn(emailOf("dev"), "Dev Member");
  await page.goto("/notifications");
  const assigned = page.getByRole("link", { name: "Sam Master assigned NTI-1 to you." });
  const mentioned = page.getByRole("link", { name: "Sam Master mentioned you in a comment on NTI-1." });
  await expect(page.getByRole("button", { name: "Unread 2" })).toBeVisible();
  await page.getByRole("listitem").filter({ has: assigned }).getByRole("button", { name: "Mark as read" }).click();
  await expect(page.getByRole("button", { name: "Unread 1" })).toBeVisible();
  await expect(assigned).toBeVisible();

  await page.getByRole("button", { name: "Unread 1" }).click();
  await expect(page.getByRole("button", { name: "Unread 1" })).toHaveAttribute("aria-pressed", "true");
  await expect(mentioned).toBeVisible();
  await expect(assigned).toBeHidden();

  await page.getByRole("button", { name: "Mark as read" }).click();
  await expect(page.getByText("You have no unread notifications.")).toBeVisible();

  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(assigned).toBeVisible();
  await expect(mentioned).toBeVisible();
});

test.describe("in a browser outside Phnom Penh", () => {
  test.use({ timezoneId: "America/New_York" });

  test("a notification moves from Today to Earlier at Phnom Penh midnight", async ({ page, baseURL }) => {
    const { signIn, emailOf } = await givenActiveSprint(page, baseURL!, "NTJ");
    await signIn(emailOf("dev"), "Dev Member");
    const { notifications } = await (await page.request.get("/api/notifications")).json();
    const day = 86_400_000;
    const offset = 7 * 3_600_000;
    const nextMidnight = (Math.floor((Date.parse(notifications[0].createdAt) + offset) / day) + 1) * day - offset;

    await page.clock.setFixedTime(nextMidnight - 1);
    await page.goto("/notifications");
    await expect(page.getByRole("region", { name: "Today" })).toContainText("assigned NTJ-1 to you.");
    await expect(page.getByRole("region", { name: "Earlier" })).toBeHidden();

    await page.clock.setFixedTime(nextMidnight);
    await page.reload();
    await expect(page.getByRole("region", { name: "Earlier" })).toContainText("assigned NTJ-1 to you.");
    await expect(page.getByRole("region", { name: "Today" })).toBeHidden();
  });
});
