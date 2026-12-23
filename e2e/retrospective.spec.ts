import { expect, test } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";

test("a member opens the Retrospective from the sidebar, and adds, edits, and deletes an entry", async ({ page, baseURL }) => {
  const headers = { origin: baseURL! };
  const post = async (path: string, data: unknown = {}) => {
    const response = await page.request.post(path, { data, headers });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return response.json();
  };
  const signIn = (email: string, name: string) => post("/api/auth/test/sign-in", { email, name });

  await signIn(e2eFirstAdminEmail, "Ada Admin");
  const ids: Record<string, number> = {};
  for (const who of ["owner", "master", "dev"]) ids[who] = (await post("/api/people/invitations", { email: `ret.${who}@nak.test` })).id;
  const projectId = (await post("/api/projects", { name: "Returns", key: "RET", productOwnerId: ids.owner, scrumMasterId: ids.master })).id as number;
  await signIn("ret.dev@nak.test", "Dev Member");
  await signIn("ret.owner@nak.test", "Olga Owner");
  await post(`/api/projects/${projectId}/stories`, { title: "Reset my password", description: "d", acceptanceCriteria: ["A link arrives"] });
  await signIn("ret.master@nak.test", "Sam Master");
  await post(`/api/projects/${projectId}/members`, { personId: ids.dev });
  await post("/api/work-items/RET-1/story-points", { storyPoints: 3 });
  const sprintId = (await post(`/api/projects/${projectId}/sprints`, { name: "Sprint 1", goal: "Recover accounts", startDate: "2026-03-02" })).id as number;
  await post(`/api/sprints/${sprintId}/items`, { key: "RET-1" });
  await post("/api/work-items/RET-1/assignee", { assigneeId: ids.dev });
  await post("/api/work-items/RET-1/timeline", { startDate: "2026-03-02", dueDate: "2026-03-06" });
  await post(`/api/sprints/${sprintId}/start`);

  await signIn("ret.dev@nak.test", "Dev Member");
  await page.goto("/");
  await page.getByRole("link", { name: "RET Retrospective" }).click();
  await expect(page.getByLabel("Sprint", { exact: true })).toHaveValue(String(sprintId));
  await expect(page.getByRole("heading", { level: 1, name: "Retrospective" })).toBeVisible();

  const columns = ["What went well", "What didn't", "Actions"].map((name) => page.getByRole("region", { name }));
  const corners = () => Promise.all(columns.map(async (column) => (await column.boundingBox())!));
  const [well, badly, actions] = await corners();
  expect([badly!.y, actions!.y]).toEqual([well!.y, well!.y]);
  expect(badly!.x).toBeGreaterThan(well!.x);
  expect(actions!.x).toBeGreaterThan(badly!.x);
  await page.setViewportSize({ width: 390, height: 844 });
  const [top, middle, bottom] = await corners();
  expect([middle!.x, bottom!.x]).toEqual([top!.x, top!.x]);
  expect(middle!.y).toBeGreaterThan(top!.y);
  expect(bottom!.y).toBeGreaterThan(middle!.y);
  await page.setViewportSize({ width: 1280, height: 720 });

  const wentWell = page.getByRole("region", { name: "What went well" });
  await wentWell.getByLabel("New entry under What went well").fill("Short reviews");
  await wentWell.getByRole("button", { name: "Add entry" }).click();
  const entry = wentWell.getByRole("listitem");
  await expect(entry).toContainText("Short reviews");
  await expect(entry).toContainText("Dev Member");
  await expect(wentWell.getByLabel("New entry under What went well")).toHaveValue("");

  await entry.getByRole("button", { name: "Edit" }).click();
  await entry.getByLabel("Edit entry").fill("Shorter reviews");
  await entry.getByRole("button", { name: "Save entry" }).click();
  await expect(entry).toContainText("Shorter reviews");
  await expect(entry).toContainText("(edited)");

  await entry.getByRole("button", { name: "Delete" }).click();
  await entry.getByRole("button", { name: "Confirm delete" }).click();
  await expect(entry).toHaveCount(0);

  await wentWell.getByLabel("New entry under What went well").fill("Kept for later");
  await wentWell.getByRole("button", { name: "Add entry" }).click();
  await expect(entry).toContainText("Kept for later");

  await signIn("ret.master@nak.test", "Sam Master");
  await post(`/api/sprints/${sprintId}/close`, { destinations: [{ key: "RET-1", sprintId: null }] });
  const nextId = (await post(`/api/projects/${projectId}/sprints`, { name: "Sprint 2", goal: "Say goodbye", startDate: "2026-03-16" })).id as number;
  await post(`/api/sprints/${nextId}/items`, { key: "RET-1" });
  await post("/api/work-items/RET-1/assignee", { assigneeId: ids.dev });
  await post("/api/work-items/RET-1/timeline", { startDate: "2026-03-16", dueDate: "2026-03-20" });
  await post(`/api/sprints/${nextId}/start`);

  await signIn("ret.dev@nak.test", "Dev Member");
  await page.reload();
  const sprintChoice = page.getByLabel("Sprint", { exact: true });
  await expect(sprintChoice).toHaveValue(String(nextId));
  await expect(entry).toHaveCount(0);
  await sprintChoice.selectOption({ label: "Sprint 1 (Closed)" });
  await expect(entry).toContainText("Kept for later");
});
