import type { Bug, BugContent, EditBugInput } from "@nak/shared";
import type { NewHistoryEvent, Repositories } from "../repositories";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { createWorkItemAccess } from "./work-item-access";
import { bottomRank, canEditBug, canWriteStories, roleIn, toBug } from "./work-item-views";

export type BugServices = {
  createBug(actor: Actor, projectId: number, content: BugContent, now: Date): Promise<Result<Bug>>;
  editBug(actor: Actor, key: string, input: EditBugInput, now: Date): Promise<Result<Bug>>;
};

type Change = Pick<NewHistoryEvent, "kind" | "oldValue" | "newValue">;

export function createBugServices(repositories: Repositories): BugServices {
  const { projects, workItems, transaction } = repositories;
  const { findByKey, reload } = createWorkItemAccess(repositories);

  return {
    createBug: (actor, projectId, content, now) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const role = roleIn(project, actor);
        if (!role) return refuse("NotProjectMember");
        const priority = content.priority ?? null;
        if (priority && !canWriteStories(role)) return refuse("NotProductOwnerOrScrumMaster");

        const number = await workItems.takeNextNumber(tx, projectId);
        const id = await workItems.createBug(tx, {
          projectId,
          number,
          title: content.title,
          description: content.description,
          stepsToReproduce: content.stepsToReproduce,
          priority,
          createdById: actor.id,
          backlogRank: bottomRank(number),
        });
        const created = {
          title: content.title,
          description: content.description,
          stepsToReproduce: content.stepsToReproduce,
        };
        const events: NewHistoryEvent[] = [
          { workItemId: id, actorId: actor.id, kind: "created", oldValue: null, newValue: created, occurredAt: now },
        ];
        if (priority) {
          events.push({ workItemId: id, actorId: actor.id, kind: "priority_changed", oldValue: null, newValue: priority, occurredAt: now });
        }
        await workItems.addHistory(tx, events);
        return reload<Bug>(tx, id, role, actor);
      }),

    editBug: (actor, key, input, now) =>
      transaction(async (tx) => {
        const row = await findByKey(tx, key);
        if (!row) return refuse("NotFound");

        const project = await projects.findRowById(tx, row.project.id);
        const role = project ? roleIn(project, actor) : undefined;
        if (!role) return refuse("NotProjectMember");
        if (row.type !== "bug") return refuse("NotFound");
        if (!canEditBug(role, actor, row)) return refuse("NotBugReporterProductOwnerOrScrumMaster");
        if (row.archivedAt) return refuse("ItemArchived");
        if (row.version !== input.version) return refuse("OutdatedVersion");

        const nextPriority = input.priority === undefined ? row.priority : input.priority;
        if (nextPriority !== row.priority && !canWriteStories(role)) return refuse("NotProductOwnerOrScrumMaster");

        const steps = row.stepsToReproduce ?? "";
        const changes: Change[] = [];
        if (row.title !== input.title) changes.push({ kind: "title_changed", oldValue: row.title, newValue: input.title });
        if (row.description !== input.description) {
          changes.push({ kind: "description_changed", oldValue: row.description, newValue: input.description });
        }
        if (steps !== input.stepsToReproduce) {
          changes.push({ kind: "steps_to_reproduce_changed", oldValue: steps, newValue: input.stepsToReproduce });
        }
        if (nextPriority !== row.priority) {
          changes.push({ kind: "priority_changed", oldValue: row.priority, newValue: nextPriority });
        }
        if (changes.length === 0) return ok(toBug(row, role, actor));

        // ! Save first: a concurrent save of the same version makes this update match no row, so nothing else is written.
        const saved = await workItems.saveIfVersion(tx, row.id, input.version, {
          title: input.title,
          description: input.description,
          stepsToReproduce: input.stepsToReproduce,
          priority: nextPriority,
        });
        if (!saved) return refuse("OutdatedVersion");

        await workItems.addHistory(
          tx,
          changes.map((change) => ({ ...change, workItemId: row.id, actorId: actor.id, occurredAt: now })),
        );
        return reload<Bug>(tx, row.id, role, actor);
      }),
  };
}
