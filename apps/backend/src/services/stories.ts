import type { Backlog, EditStoryInput, MembershipRole, Story, StoryContent, WorkItem } from "@nak/shared";
import type { NewHistoryEvent, Repositories, Tx, WorkItemRow } from "../repositories";
import { createAdministratorAccess } from "./access";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { canWriteStories, keyOf, parseKey, roleIn, toStory, toTask } from "./work-item-views";

export type StoryServices = {
  createStory(actor: Actor, projectId: number, content: StoryContent, now: Date): Promise<Result<Story>>;
  showBacklog(actor: Actor, projectId: number): Promise<Result<Backlog>>;
  showWorkItem(actor: Actor, key: string): Promise<Result<WorkItem>>;
  editStory(actor: Actor, key: string, input: EditStoryInput, now: Date): Promise<Result<Story>>;
};

// TODO: Replace with a rank that can sit between two others when Product Owners can reorder the Backlog.
const bottomRank = (number: number) => String(number).padStart(10, "0");

function checkCanWrite(role: MembershipRole | undefined): Result<null> {
  if (!role) return refuse("NotProjectMember");
  return canWriteStories(role) ? ok(null) : refuse("NotProductOwnerOrScrumMaster");
}

function changesBetween(row: WorkItemRow, input: StoryContent): Pick<NewHistoryEvent, "kind" | "oldValue" | "newValue">[] {
  const criteria = row.acceptanceCriteria.map((criterion) => criterion.text);
  const changes: Pick<NewHistoryEvent, "kind" | "oldValue" | "newValue">[] = [];
  if (row.title !== input.title) {
    changes.push({ kind: "title_changed", oldValue: row.title, newValue: input.title });
  }
  if (row.description !== input.description) {
    changes.push({ kind: "description_changed", oldValue: row.description, newValue: input.description });
  }
  if (JSON.stringify(criteria) !== JSON.stringify(input.acceptanceCriteria)) {
    changes.push({ kind: "acceptance_criteria_changed", oldValue: criteria, newValue: input.acceptanceCriteria });
  }
  return changes;
}

export function createStoryServices(repositories: Repositories): StoryServices {
  const { projects, workItems, transaction } = repositories;
  const { isAdministrator } = createAdministratorAccess(repositories);

  async function reload(tx: Tx, id: number, role: MembershipRole): Promise<Result<Story>> {
    const row = await workItems.findById(tx, id);
    return row ? ok(toStory(row, role)) : refuse("NotFound");
  }

  async function readableRole(
    tx: Tx,
    actor: Actor,
    projectId: number,
  ): Promise<Result<{ role: MembershipRole | undefined }>> {
    const project = await projects.findRowById(tx, projectId);
    if (!project) return refuse("NotFound");
    const role = roleIn(project, actor);
    if (!role && !(await isAdministrator(tx, actor))) return refuse("NotProjectMember");
    return ok({ role });
  }

  return {
    createStory: (actor, projectId, content, now) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const role = roleIn(project, actor);
        const permitted = checkCanWrite(role);
        if (!permitted.ok) return permitted;

        const number = await workItems.takeNextNumber(tx, projectId);
        const id = await workItems.createStory(tx, {
          projectId,
          number,
          title: content.title,
          description: content.description,
          createdById: actor.id,
          backlogRank: bottomRank(number),
        });
        await workItems.replaceCriteria(tx, id, content.acceptanceCriteria);
        await workItems.addHistory(tx, [
          { workItemId: id, actorId: actor.id, kind: "created", oldValue: null, newValue: content, occurredAt: now },
        ]);
        return reload(tx, id, role!);
      }),

    showBacklog: (actor, projectId) =>
      transaction(async (tx) => {
        const readable = await readableRole(tx, actor, projectId);
        if (!readable.ok) return readable;

        const rows = await workItems.listBacklog(tx, projectId);
        return ok({
          canWrite: canWriteStories(readable.value.role),
          stories: rows.map((row) => ({ key: keyOf(row), title: row.title })),
        });
      }),

    showWorkItem: (actor, key) =>
      transaction(async (tx) => {
        const parsed = parseKey(key);
        const row = parsed && (await workItems.findByKey(tx, parsed.projectKey, parsed.number));
        if (!row) return refuse("NotFound");

        const readable = await readableRole(tx, actor, row.project.id);
        if (!readable.ok) return readable;
        return ok(row.type === "task" ? toTask(row, readable.value.role) : toStory(row, readable.value.role));
      }),

    editStory: (actor, key, input, now) =>
      transaction(async (tx) => {
        const parsed = parseKey(key);
        const row = parsed && (await workItems.findByKey(tx, parsed.projectKey, parsed.number));
        if (!row || row.type !== "story") return refuse("NotFound");

        const project = await projects.findRowById(tx, row.project.id);
        const role = project ? roleIn(project, actor) : undefined;
        const permitted = checkCanWrite(role);
        if (!permitted.ok) return permitted;
        if (row.version !== input.version) return refuse("OutdatedVersion");

        const changes = changesBetween(row, input);
        if (changes.length === 0) return ok(toStory(row, role));

        // ! Save first: a concurrent save of the same version makes this update match no row, so nothing else is written.
        const saved = await workItems.saveIfVersion(tx, row.id, input.version, {
          title: input.title,
          description: input.description,
        });
        if (!saved) return refuse("OutdatedVersion");

        if (changes.some((change) => change.kind === "acceptance_criteria_changed")) {
          await workItems.replaceCriteria(tx, row.id, input.acceptanceCriteria);
        }
        await workItems.addHistory(
          tx,
          changes.map((change) => ({ ...change, workItemId: row.id, actorId: actor.id, occurredAt: now })),
        );
        return reload(tx, row.id, role!);
      }),
  };
}
