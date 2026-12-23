import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";
import { drag, moveTo } from "./helpers";

async function givenActiveSprint(page: Page, baseURL: string, projectKey: string) {
  const headers = { origin: baseURL };
  const signIn = (email: string, name: string) =>
    page.request.post("/api/auth/test/sign-in", { data: { email, name }, headers });
  const emailOf = (role: string) => `${projectKey.toLowerCase()}.${role}@nak.test`;

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const ids: Record<string, number> = {};
  for (const role of ["owner", "master", "dev", "tester"]) {
    const response = await page.request.post("/api/people/invitations", { data: { email: emailOf(role) }, headers });
    ids[role] = (await response.json()).id;
  }
  const project = await page.request.post("/api/projects", {
    data: { name: "Move work", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
    headers,
  });
  const projectId = (await project.json()).id as number;

  await signIn(emailOf("dev"), "Dev Member");
  await signIn(emailOf("tester"), "Tess Tester");
  await signIn(emailOf("owner"), "Olga Owner");
  await page.request.post(`/api/projects/${projectId}/stories`, {
    data: { title: "Reset my password", description: "As a user...", acceptanceCriteria: ["A link arrives"] },
    headers,
  });

  await signIn(emailOf("master"), "Sam Master");
  for (const role of ["dev", "tester"]) {
    await page.request.post(`/api/projects/${projectId}/members`, { data: { personId: ids[role] }, headers });
  }
  await page.request.post(`/api/work-items/${projectKey}-1/story-points`, { data: { storyPoints: 5 }, headers });
  const sprint = await page.request.post(`/api/projects/${projectId}/sprints`, {
    data: { name: "Sprint 1", goal: "Let people recover accounts", startDate: "2026-03-02" },
    headers,
  });
  const sprintId = (await sprint.json()).id as number;
  await page.request.post(`/api/sprints/${sprintId}/items`, { data: { key: `${projectKey}-1` }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/assignee`, { data: { assigneeId: ids.dev }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/timeline`, { data: { startDate: "2026-03-02", dueDate: "2026-03-06" }, headers });
  await page.request.post(`/api/work-items/${projectKey}-1/tasks`, { data: { title: "Send the link", description: "" }, headers });
  await page.request.post(`/api/work-items/${projectKey}-2/assignee`, { data: { assigneeId: ids.tester }, headers });
  await page.request.post(`/api/sprints/${sprintId}/start`, { data: {}, headers });
  return { projectId, signIn, emailOf };
}

test("a Team Member moves their Story across the Board, and the open Task stops it entering In Review", async ({ page, baseURL }) => {
  const { projectId, signIn, emailOf } = await givenActiveSprint(page, baseURL!, "BRD");
  await signIn(emailOf("dev"), "Dev Member");

  await page.goto(`/projects/${projectId}/board`);
  const todo = page.getByRole("region", { name: "To Do" });
  await expect(todo).toContainText("BRD-1");
  await expect(todo).toContainText("Reset my password");
  await expect(todo).toContainText("Dev Member");
  await expect(todo).toContainText(/Due 6 Mar/);
  await expect(todo).toContainText("5 points");
  await expect(todo).toContainText("Overdue");
  await expect(page.getByRole("main")).toContainText("The Sprint has ended");
  await expect(page.getByRole("main")).toContainText("0 of 5 points accepted");
  await expect(page.getByRole("button", { name: "Actions for BRD-2" })).toHaveCount(0);

  await moveTo(page, "BRD-1", "In Progress");
  await expect(page.getByRole("region", { name: "In Progress" })).toContainText("BRD-1");

  await moveTo(page, "BRD-1", "In Review");
  await expect(page.getByRole("alert")).toContainText("Every Task must be Done before the Story can enter In Review. Still open: BRD-2 Send the link.");
  await expect(page.getByRole("region", { name: "In Progress" })).toContainText("BRD-1");

  // * The menu offers no move to Done, so only a drag can ask for it.
  await page.getByRole("button", { name: "Actions for BRD-1" }).click();
  await expect(page.getByRole("menuitem", { name: "Move to To Do" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Move to Done" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await drag(page, page.getByRole("listitem").filter({ hasText: "Reset my password" }).first(), page.getByRole("region", { name: "Done" }));
  await expect(page.getByRole("alert")).toContainText("A Story or Bug reaches Done only when the Product Owner accepts it.");
});

test("a Task is marked Done by its Assignee, then the Story enters In Review and the Board filters by person", async ({ page, baseURL }) => {
  const { projectId, signIn, emailOf } = await givenActiveSprint(page, baseURL!, "BRE");
  await signIn(emailOf("tester"), "Tess Tester");

  await page.goto(`/projects/${projectId}/board`);
  await moveTo(page, "BRE-2", "Done");
  await expect(page.getByRole("region", { name: "Done" })).toContainText("BRE-2");
  await expect(page.getByRole("button", { name: "Actions for BRE-1" })).toHaveCount(0);

  await signIn(emailOf("master"), "Sam Master");
  await page.goto(`/projects/${projectId}/board`);
  await moveTo(page, "BRE-1", "In Review");
  await expect(page.getByRole("region", { name: "In Review" })).toContainText("BRE-1");

  await page.getByRole("group", { name: "Filter by person" }).getByRole("button", { name: "Tess Tester" }).click();
  await expect(page.getByRole("region", { name: "Done" })).toContainText("BRE-2");
  await expect(page.getByRole("region", { name: "In Review" })).not.toContainText("BRE-1");

  await signIn(emailOf("owner"), "Olga Owner");
  await page.goto(`/projects/${projectId}/board`);
  await page.getByRole("button", { name: "Actions for BRE-1" }).click();
  await page.getByRole("menuitem", { name: "Review and accept" }).click();
  await expect(page.getByRole("dialog", { name: "BRE-1" }).getByRole("heading", { name: "BRE-1 Reset my password" })).toBeVisible();

  await page.goto("/work-items/BRE-1");
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: /Changed the Status.*In Review in Sprint 1/ })).toBeVisible();
});

test("a Team Member drags a Work Item to another Status", async ({ page, baseURL }) => {
  const { projectId, signIn, emailOf } = await givenActiveSprint(page, baseURL!, "BRF");
  await signIn(emailOf("dev"), "Dev Member");

  await page.goto(`/projects/${projectId}/board`);
  await drag(page, page.getByRole("listitem").filter({ hasText: "Reset my password" }), page.getByRole("region", { name: "In Progress" }));
  await expect(page.getByRole("region", { name: "In Progress" })).toContainText("BRF-1");
  await expect(page.getByRole("region", { name: "To Do" })).not.toContainText("Reset my password");
});

test("a Work Item opens in a drawer over the Board and closes back to it", async ({ page, baseURL }) => {
  const { projectId, signIn, emailOf } = await givenActiveSprint(page, baseURL!, "BRG");
  await signIn(emailOf("dev"), "Dev Member");

  await page.goto(`/projects/${projectId}/board`);
  await page.getByRole("link", { name: "BRG-1", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "BRG-1" });
  await expect(drawer.getByRole("heading", { name: "BRG-1 Reset my password" })).toBeVisible();
  await expect(page).toHaveURL(`/projects/${projectId}/board`);
  await expect(drawer.getByRole("textbox", { name: "Title" })).toHaveCount(0);
  await expect(drawer.getByRole("complementary", { name: "Details" })).toContainText("Dev Member");
  await drawer.getByRole("tab", { name: "History" }).click();
  await expect(drawer.getByRole("listitem").filter({ hasText: "Created the Story" })).toBeVisible();

  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).toHaveCount(0);
});

test("Timelines on a Story and its Tasks read as short dates", async ({ page, baseURL }) => {
  const { signIn, emailOf } = await givenActiveSprint(page, baseURL!, "BRT");
  const headers = { origin: baseURL! };
  const { tasks } = await (await page.request.get("/api/work-items/BRT-1")).json();
  const task = tasks[0].key as string;
  const { members } = await (await page.request.get(`/api/projects/${(await (await page.request.get("/api/work-items/BRT-1")).json()).projectId}`)).json();
  const assigneeId = members.find((member: { name: string }) => member.name === "Dev Member").personId;
  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/work-items/${task}/assignee`, { data: { assigneeId }, headers });
  await page.request.post(`/api/work-items/${task}/timeline`, { data: { startDate: "2026-03-03", dueDate: "2026-03-05" }, headers });

  await signIn(emailOf("owner"), "Olga Owner");
  await page.goto("/work-items/BRT-1");
  await expect(page.getByRole("region", { name: "Tasks" })).toContainText(/3 Mar( 2026)? to 5 Mar/);
  await expect(page.getByRole("complementary", { name: "Details" })).toContainText(/2 Mar( 2026)? to 6 Mar/);
});
