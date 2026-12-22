import type { Backlog, BacklogFilter, EditStoryInput, MembershipRole, Story, StoryContent, WorkItem } from "@nak/shared";
import type { NewHistoryEvent, Repositories, Tx, WorkItemRow } from "../repositories";
import { createAdministratorAccess } from "./access";
import { createNotifier, holderOf, type NotificationDraft } from "./notifier";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { bottomRank, canWriteStories, keyOf, missingOf, parseKey, roleIn, toStory, toWorkItem } from "./work-item-views";

export type StoryServices = {
  createStory(actor: Actor, projectId: number, content: StoryContent, now: Date): Promise<Result<Story>>;
  showBacklog(actor: Actor, projectId: number, filter?: BacklogFilter): Promise<Result<Backlog>>;
  showWorkItem(actor: Actor, key: string): Promise<Result<WorkItem>>;
  editStory(actor: Actor, key: string, input: EditStoryInput, now: Date): Promise<Result<Story>>;
};

function checkCanWrite(role: MembershipRole | undefined): Result<null> {
  if (!role) return refuse("NotProjectMember");
  return canWriteStories(role) ? ok(null) : refuse("NotProductOwnerOrScrumMaster");
}

const epicKeyOf = (row: WorkItemRow) => (row.epic ? keyOf({ number: row.epic.number, project: row.project }) : null);

function matchesFilter(
  item: { key: string; title: string; type: "story" | "bug"; epicKey: string | null; ready: boolean },
  filter: BacklogFilter,
): boolean {
  const search = filter.search?.toLowerCase() ?? "";
  return (
    (item.key.toLowerCase().includes(search) || item.title.toLowerCase().includes(search)) &&
    (filter.type === undefined || item.type === filter.type) &&
    (filter.epic === undefined || item.epicKey === filter.epic.toUpperCase()) &&
    (filter.ready === undefined || item.ready === filter.ready)
  );
}

function changesBetween(
  row: WorkItemRow,
  input: StoryContent,
  nextEpicKey: string | null,
): Pick<NewHistoryEvent, "kind" | "oldValue" | "newValue">[] {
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
  if (epicKeyOf(row) !== nextEpicKey) {
    changes.push({ kind: "epic_changed", oldValue: epicKeyOf(row), newValue: nextEpicKey });
  }
  return changes;
}

export function createStoryServices(repositories: Repositories): StoryServices {
  const { projects, workItems, transaction } = repositories;
  const { isAdministrator } = createAdministratorAccess(repositories);
  const { notify } = createNotifier(repositories);

  async function reload(tx: Tx, id: number, role: MembershipRole, actor: Actor): Promise<Result<Story>> {
    const row = await workItems.findById(tx, id);
    return row ? ok(toStory(row, role, actor)) : refuse("NotFound");
  }

  async function epicIdFor(tx: Tx, projectKey: string, epicKey: string | null): Promise<Result<number | null>> {
    if (epicKey === null) return ok(null);
    const parsed = parseKey(epicKey);
    const epic = parsed && (await workItems.findByKey(tx, parsed.projectKey, parsed.number));
    return epic && epic.type === "epic" && !epic.archivedAt && epic.project.key === projectKey ? ok(epic.id) : refuse("NotFound");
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

        const epicKey = content.epicKey?.toUpperCase() ?? null;
        const epicId = await epicIdFor(tx, project.key, epicKey);
        if (!epicId.ok) return epicId;

        const number = await workItems.takeNextNumber(tx, projectId);
        const id = await workItems.createStory(tx, {
          projectId,
          number,
          title: content.title,
          description: content.description,
          epicId: epicId.value,
          createdById: actor.id,
          backlogRank: bottomRank(number),
        });
        await workItems.replaceCriteria(tx, id, content.acceptanceCriteria);
        const created = {
          title: content.title,
          description: content.description,
          acceptanceCriteria: content.acceptanceCriteria,
        };
        const events: NewHistoryEvent[] = [
          { workItemId: id, actorId: actor.id, kind: "created", oldValue: null, newValue: created, occurredAt: now },
        ];
        if (epicKey) {
          events.push({ workItemId: id, actorId: actor.id, kind: "epic_changed", oldValue: null, newValue: epicKey, occurredAt: now });
        }
        await workItems.addHistory(tx, events);
        return reload(tx, id, role!, actor);
      }),

    showBacklog: (actor, projectId, filter = {}) =>
      transaction(async (tx) => {
        const readable = await readableRole(tx, actor, projectId);
        if (!readable.ok) return readable;

        const [rows, epics] = await Promise.all([
          workItems.listBacklog(tx, projectId),
          workItems.listEpics(tx, projectId),
        ]);
        return ok({
          canWrite: canWriteStories(readable.value.role),
          canReportBug: readable.value.role !== undefined,
          canRank: readable.value.role === "product_owner",
          items: rows.flatMap((row) => {
            if (row.type !== "story" && row.type !== "bug") return [];
            const missing = missingOf({ ...row, criteriaCount: row._count.acceptanceCriteria });
            const item = {
              key: keyOf(row),
              title: row.title,
              type: row.type,
              storyPoints: row.storyPoints,
              epicKey: row.epic && keyOf({ number: row.epic.number, project: row.project }),
              ready: missing.length === 0,
              missing,
            };
            return matchesFilter(item, filter) ? [item] : [];
          }),
          epics: epics.map((epic) => ({ key: keyOf(epic), title: epic.title })),
        });
      }),

    showWorkItem: (actor, key) =>
      transaction(async (tx) => {
        const parsed = parseKey(key);
        const row = parsed && (await workItems.findByKey(tx, parsed.projectKey, parsed.number));
        if (!row) return refuse("NotFound");

        const readable = await readableRole(tx, actor, row.project.id);
        if (!readable.ok) return readable;
        return ok(toWorkItem(row, readable.value.role, actor));
      }),

    editStory: (actor, key, input, now) =>
      transaction(async (tx) => {
        const parsed = parseKey(key);
        const row = parsed && (await workItems.findByKey(tx, parsed.projectKey, parsed.number));
        if (!row || row.type !== "story") return refuse("NotFound");

        const project = await projects.findRowById(tx, row.project.id);
        const role = roleIn(project, actor);
        const permitted = checkCanWrite(role);
        if (!permitted.ok) return permitted;
        if (row.archivedAt) return refuse("ItemArchived");
        if (row.version !== input.version) return refuse("OutdatedVersion");

        const nextEpicKey = input.epicKey === undefined ? epicKeyOf(row) : (input.epicKey?.toUpperCase() ?? null);
        const epicId = await epicIdFor(tx, row.project.key, nextEpicKey);
        if (!epicId.ok) return epicId;

        const changes = changesBetween(row, input, nextEpicKey);
        if (changes.length === 0) return ok(toStory(row, role, actor));

        // ! Save first: a concurrent save of the same version makes this update match no row, so nothing else is written.
        const saved = await workItems.saveIfVersion(tx, row.id, input.version, {
          title: input.title,
          description: input.description,
          epicId: epicId.value,
        });
        if (!saved) return refuse("OutdatedVersion");

        if (changes.some((change) => change.kind === "acceptance_criteria_changed")) {
          await workItems.replaceCriteria(tx, row.id, input.acceptanceCriteria);
        }
        await workItems.addHistory(
          tx,
          changes.map((change) => ({ ...change, workItemId: row.id, actorId: actor.id, occurredAt: now })),
        );

        const drafts: NotificationDraft[] = [];
        const contentChanged = changes.some((change) => change.kind === "description_changed" || change.kind === "acceptance_criteria_changed");
        if (contentChanged && row.sprint && row.assignee) {
          drafts.push({ recipientId: row.assignee.id, kind: "story_content_changed", workItemId: row.id });
        }
        const scrumMasterId = holderOf(project!, "scrum_master");
        if (row.sprint?.state === "active" && scrumMasterId !== undefined) {
          drafts.push({ recipientId: scrumMasterId, kind: "story_edited", workItemId: row.id });
        }
        await notify(tx, actor.id, drafts, now);
        return reload(tx, row.id, role!, actor);
      }),
  };
}
