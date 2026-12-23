import { expect, test, type Page } from "@playwright/test";
import { e2eFirstAdminEmail } from "../playwright.config";
import { createSprint } from "./helpers";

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
    data: { name: "Sprint planning", key: projectKey, productOwnerId: ids.owner, scrumMasterId: ids.master },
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

  await signIn(emailOf("master"), "Sam Master");
  await page.request.post(`/api/work-items/${projectKey}-1/story-points`, { data: { storyPoints: 5 }, headers });
  await page.request.post(`/api/work-items/${projectKey}-3/story-points`, { data: { storyPoints: 1 }, headers });
}

test("the Scrum Master plans a Sprint, fills it with Ready items, and takes one out again", async ({ page, baseURL }) => {
  await givenBacklog(page, baseURL!, "SPN");

  await page.goto("/");
  await page.getByRole("link", { name: "SPN Sprint planning" }).click();
  await page.getByRole("link", { name: "SPN Sprints" }).click();
  await createSprint(page, "Sprint 1", "Let people recover accounts", "2026-03-02");
  const card = page.getByRole("region", { name: "Sprint 1" });
  await expect(card).toContainText("2 Mar to 15 Mar · 0 points");

  await page.getByRole("button", { name: "Edit Sprint 1" }).click();
  const edit = page.getByRole("dialog", { name: "Edit Sprint 1" });
  await edit.getByLabel("Sprint goal").fill("Let people get back in");
  await edit.getByRole("button", { name: "Save Sprint" }).click();
  await expect(edit).toHaveCount(0);
  await expect(card).toContainText("Let people get back in");

  await page.getByRole("link", { name: "SPN Backlog" }).click();
  const backlog = page.getByRole("list", { name: "Backlog" }).getByRole("listitem");
  const moveIntoSprint = async (key: string) => {
    await page.getByRole("button", { name: `Actions for ${key}` }).click();
    await page.getByRole("menuitem", { name: "Move to Sprint 1" }).click();
  };
  await moveIntoSprint("SPN-2");
  await expect(page.getByRole("alert")).toContainText(
    "SPN-2 did not move into the Sprint. This item is not Ready, so it can't enter a Sprint. It needs a description, an acceptance criterion, Story Points.",
  );
  await expect(backlog).toHaveCount(3);

  await moveIntoSprint("SPN-1");
  await moveIntoSprint("SPN-3");
  await expect(backlog).toHaveCount(1);
  await expect(backlog.first()).toContainText("SPN-2");
  const planned = page.getByRole("region", { name: "Sprint 1" });
  await expect(planned).toContainText("6 points");
  await expect(planned.getByText("1 point", { exact: true })).toBeVisible();
  await expect(planned.getByRole("listitem")).toContainText(["SPN-1", "SPN-3"]);

  await page.getByRole("link", { name: "SPN Sprints" }).click();
  await expect(card).toContainText("6 points");
  await expect(page.getByRole("list", { name: "Items in Sprint 1", exact: true })).toContainText("SPN-1");
  await expect(page.getByRole("list", { name: "Items in Sprint 1", exact: true })).toContainText("SPN-3");

  await page.getByRole("button", { name: "Take SPN-3 out of Sprint 1" }).click();
  await expect(card).toContainText("· 5 points");

  await page.getByRole("link", { name: "SPN Backlog" }).click();
  await expect(backlog).toHaveCount(2);
  await expect(backlog.first()).toContainText("SPN-3");

  await page.goto("/work-items/SPN-1");
  await expect(page.getByRole("complementary", { name: "Details" })).toContainText("Sprint 1");
  await page.getByRole("button", { name: "Archive Story" }).click();
  await page.getByRole("button", { name: "Confirm archive" }).click();
  await expect(page.getByRole("alert")).toContainText("is in a Sprint");
});
