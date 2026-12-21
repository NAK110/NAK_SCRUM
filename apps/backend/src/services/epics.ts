import type { EditEpicInput, Epic, EpicContent, MembershipRole } from "@nak/shared";
import type { NewHistoryEvent, Repositories } from "../repositories";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { createWorkItemAccess } from "./work-item-access";
import { canWriteStories, roleIn, toEpic } from "./work-item-views";

export type EpicServices = {
  createEpic(actor: Actor, projectId: number, content: EpicContent, now: Date): Promise<Result<Epic>>;
  editEpic(actor: Actor, key: string, input: EditEpicInput, now: Date): Promise<Result<Epic>>;
};

function checkCanWrite(role: MembershipRole | undefined): Result<null> {
  if (!role) return refuse("NotProjectMember");
  return canWriteStories(role) ? ok(null) : refuse("NotProductOwnerOrScrumMaster");
}

export function createEpicServices(repositories: Repositories): EpicServices {
  const { projects, workItems, transaction } = repositories;
  const { findByKey, reload } = createWorkItemAccess(repositories);

  return {
    createEpic: (actor, projectId, content, now) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const role = roleIn(project, actor);
        const permitted = checkCanWrite(role);
        if (!permitted.ok) return permitted;

        const number = await workItems.takeNextNumber(tx, projectId);
        const id = await workItems.createEpic(tx, {
          projectId,
          number,
          title: content.title,
          description: content.description,
          createdById: actor.id,
        });
        await workItems.addHistory(tx, [
          {
            workItemId: id,
            actorId: actor.id,
            kind: "created",
            oldValue: null,
            newValue: { title: content.title, description: content.description },
            occurredAt: now,
          },
        ]);
        return reload<Epic>(tx, id, role, actor);
      }),

    editEpic: (actor, key, input, now) =>
      transaction(async (tx) => {
        const row = await findByKey(tx, key);
        if (!row) return refuse("NotFound");

        const project = await projects.findRowById(tx, row.project.id);
        const role = project ? roleIn(project, actor) : undefined;
        const permitted = checkCanWrite(role);
        if (!permitted.ok) return permitted;
        if (row.type !== "epic") return refuse("NotFound");
        if (row.archivedAt) return refuse("ItemArchived");
        if (row.version !== input.version) return refuse("OutdatedVersion");

        const changes: Pick<NewHistoryEvent, "kind" | "oldValue" | "newValue">[] = [];
        if (row.title !== input.title) changes.push({ kind: "title_changed", oldValue: row.title, newValue: input.title });
        if (row.description !== input.description) {
          changes.push({ kind: "description_changed", oldValue: row.description, newValue: input.description });
        }
        if (changes.length === 0) return ok(toEpic(row, role));

        // ! Save first: a concurrent save of the same version makes this update match no row, so nothing else is written.
        const saved = await workItems.saveIfVersion(tx, row.id, input.version, {
          title: input.title,
          description: input.description,
        });
        if (!saved) return refuse("OutdatedVersion");

        await workItems.addHistory(
          tx,
          changes.map((change) => ({ ...change, workItemId: row.id, actorId: actor.id, occurredAt: now })),
        );
        return reload<Epic>(tx, row.id, role, actor);
      }),
  };
}
