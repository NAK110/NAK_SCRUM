import type { Backlog, EditStoryInput, MembershipRole, Story, StoryContent } from "@nak/shared";
import type { NewHistoryEvent, Repositories, Tx, WorkItemRow } from "../repositories";
import { createAdministratorAccess } from "./access";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";

export type StoryServices = {
  createStory(actor: Actor, projectId: number, content: StoryContent, now: Date): Promise<Result<Story>>;
  showBacklog(actor: Actor, projectId: number): Promise<Result<Backlog>>;
  showWorkItem(actor: Actor, key: string): Promise<Result<Story>>;
  editStory(actor: Actor, key: string, input: EditStoryInput, now: Date): Promise<Result<Story>>;
};

const keyPattern = /^([A-Z][A-Z0-9]{1,9})-([1-9]\d{0,8})$/;

export function parseKey(key: string): { projectKey: string; number: number } | null {
  const match = keyPattern.exec(key);
  return match ? { projectKey: match[1]!, number: Number(match[2]) } : null;
}

const keyOf = (row: { number: number; project: { key: string } }) => `${row.project.key}-${row.number}`;

const roleIn = (project: { memberships: { personId: number; role: MembershipRole }[] }, actor: Actor) =>
  project.memberships.find((member) => member.personId === actor.id)?.role;

const canWriteStories = (role: MembershipRole | undefined) => role === "product_owner" || role === "scrum_master";

// TODO: Replace with a rank that can sit between two others when Product Owners can reorder the Backlog.
const bottomRank = (number: number) => String(number).padStart(10, "0");

function toStory(row: WorkItemRow, canEdit: boolean): Story {
  return {
    key: keyOf(row),
    title: row.title,
    description: row.description,
    acceptanceCriteria: row.acceptanceCriteria.map((criterion) => criterion.text),
    version: row.version,
    canEdit,
    history: row.historyEvents.map((event) => ({
      id: event.id,
      kind: event.kind,
      actor: event.actor,
      occurredAt: event.occurredAt.toISOString(),
      oldValue: event.oldValue,
      newValue: event.newValue,
    })),
  };
}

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

  async function reload(tx: Tx, id: number): Promise<Result<Story>> {
    const row = await workItems.findById(tx, id);
    return row ? ok(toStory(row, true)) : refuse("NotFound");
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
        const permitted = checkCanWrite(roleIn(project, actor));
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
        return reload(tx, id);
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
        return ok(toStory(row, canWriteStories(readable.value.role)));
      }),

    editStory: (actor, key, input, now) =>
      transaction(async (tx) => {
        const parsed = parseKey(key);
        const row = parsed && (await workItems.findByKey(tx, parsed.projectKey, parsed.number));
        if (!row) return refuse("NotFound");

        const project = await projects.findRowById(tx, row.project.id);
        const permitted = checkCanWrite(project ? roleIn(project, actor) : undefined);
        if (!permitted.ok) return permitted;
        if (row.version !== input.version) return refuse("OutdatedVersion");

        const changes = changesBetween(row, input);
        if (changes.length === 0) return ok(toStory(row, true));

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
        return reload(tx, row.id);
      }),
  };
}
