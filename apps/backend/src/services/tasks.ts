import type { EditTaskInput, MembershipRole, Task, TaskContent } from "@nak/shared";
import type { NewHistoryEvent, Repositories, Tx, WorkItemRow } from "../repositories";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { canWriteTasks, isOpenForTasks, parseKey, roleIn, toTask } from "./work-item-views";

export type TaskServices = {
  createTask(actor: Actor, storyKey: string, content: TaskContent, now: Date): Promise<Result<Task>>;
  editTask(actor: Actor, key: string, input: EditTaskInput, now: Date): Promise<Result<Task>>;
};

function checkCanWrite(role: MembershipRole | undefined): Result<null> {
  if (!role) return refuse("NotProjectMember");
  return canWriteTasks(role) ? ok(null) : refuse("NotScrumMasterOrTeamMember");
}

function changesBetween(row: WorkItemRow, input: TaskContent): Pick<NewHistoryEvent, "kind" | "oldValue" | "newValue">[] {
  const changes: Pick<NewHistoryEvent, "kind" | "oldValue" | "newValue">[] = [];
  if (row.title !== input.title) {
    changes.push({ kind: "title_changed", oldValue: row.title, newValue: input.title });
  }
  if (row.description !== input.description) {
    changes.push({ kind: "description_changed", oldValue: row.description, newValue: input.description });
  }
  return changes;
}

export function createTaskServices(repositories: Repositories): TaskServices {
  const { projects, workItems, transaction } = repositories;

  async function findByKey(tx: Tx, key: string) {
    const parsed = parseKey(key);
    return parsed ? workItems.findByKey(tx, parsed.projectKey, parsed.number) : null;
  }

  async function roleOf(tx: Tx, actor: Actor, projectId: number) {
    const project = await projects.findRowById(tx, projectId);
    return project ? roleIn(project, actor) : undefined;
  }

  return {
    createTask: (actor, storyKey, content, now) =>
      transaction(async (tx) => {
        const found = await findByKey(tx, storyKey);
        if (!found) return refuse("NotFound");
        const role = await roleOf(tx, actor, found.project.id);
        const permitted = checkCanWrite(role);
        if (!permitted.ok) return permitted;

        // ! Moving a Story to In Review takes the same Project lock. Without it a Task could be created in the instant after the move checked that every Task was Done, leaving an open Task in a Story that is In Review.
        await workItems.lockProject(tx, found.project.id);
        const story = await workItems.findById(tx, found.id);
        if (!story) return refuse("NotFound");
        if (story.type !== "story") return refuse("OnlyStoriesHaveTasks");
        if (story.archivedAt) return refuse("ItemArchived");
        if (!isOpenForTasks(story)) return refuse("StoryNotOpenForTasks");

        const number = await workItems.takeNextNumber(tx, story.project.id);
        const id = await workItems.createTask(tx, {
          projectId: story.project.id,
          number,
          title: content.title,
          description: content.description,
          createdById: actor.id,
          storyId: story.id,
        });
        await workItems.addHistory(tx, [
          { workItemId: id, actorId: actor.id, kind: "created", oldValue: null, newValue: content, occurredAt: now },
        ]);
        const created = await workItems.findById(tx, id);
        return created ? ok(toTask(created, role, actor)) : refuse("NotFound");
      }),

    editTask: (actor, key, input, now) =>
      transaction(async (tx) => {
        const row = await findByKey(tx, key);
        if (!row || row.type !== "task") return refuse("NotFound");
        const role = await roleOf(tx, actor, row.project.id);
        const permitted = checkCanWrite(role);
        if (!permitted.ok) return permitted;
        if (row.archivedAt) return refuse("ItemArchived");
        if (row.version !== input.version) return refuse("OutdatedVersion");

        const changes = changesBetween(row, input);
        if (changes.length === 0) return ok(toTask(row, role, actor));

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
        const edited = await workItems.findById(tx, row.id);
        return edited ? ok(toTask(edited, role, actor)) : refuse("NotFound");
      }),
  };
}
