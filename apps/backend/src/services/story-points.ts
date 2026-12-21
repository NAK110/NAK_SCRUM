import type { StoryPoints, WorkItem } from "@nak/shared";
import type { Repositories } from "../repositories";
import { sprintOf } from "./assignments";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { createWorkItemAccess } from "./work-item-access";
import { canSetStoryPoints, roleIn, toWorkItem } from "./work-item-views";

export type StoryPointServices = {
  setStoryPoints(actor: Actor, key: string, storyPoints: StoryPoints, now: Date): Promise<Result<WorkItem>>;
};

export function createStoryPointServices(repositories: Repositories): StoryPointServices {
  const { projects, workItems, transaction } = repositories;
  const { findByKey, reload } = createWorkItemAccess(repositories);

  return {
    setStoryPoints: (actor, key, storyPoints, now) =>
      transaction(async (tx) => {
        const row = await findByKey(tx, key);
        if (!row) return refuse("NotFound");

        const project = await projects.findRowById(tx, row.project.id);
        const role = project ? roleIn(project, actor) : undefined;
        if (!role) return refuse("NotProjectMember");
        if (!canSetStoryPoints(role)) return refuse("NotScrumMaster");
        if (row.type !== "story" && row.type !== "bug") return refuse("OnlyStoriesAndBugsHaveStoryPoints");
        if (row.archivedAt) return refuse("ItemArchived");
        if (row.storyPoints === storyPoints) return ok(toWorkItem(row, role, actor));

        await workItems.saveStoryPoints(tx, row.id, storyPoints);
        await workItems.addHistory(tx, [
          {
            workItemId: row.id,
            actorId: actor.id,
            kind: "story_points_changed",
            oldValue: row.storyPoints,
            newValue: storyPoints,
            occurredAt: now,
            sprintId: sprintOf(row)?.id,
          },
        ]);
        return reload(tx, row.id, role, actor);
      }),
  };
}
