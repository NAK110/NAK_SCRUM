import type { Retrospective, RetrospectiveEntry, RetrospectiveEntryInput, RetrospectiveEntryText } from "@nak/shared";
import type { Repositories, RetrospectiveEntryRow, Tx } from "../repositories";
import { createAdministratorAccess } from "./access";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { roleIn } from "./work-item-views";
import { trimmedText } from "./written-text";

export type RetrospectiveServices = {
  showRetrospective(actor: Actor, projectId: number, sprintId?: number): Promise<Result<Retrospective>>;
  addRetrospectiveEntry(actor: Actor, sprintId: number, input: RetrospectiveEntryInput, now: Date): Promise<Result<RetrospectiveEntry>>;
  editRetrospectiveEntry(actor: Actor, entryId: number, input: RetrospectiveEntryText, now: Date): Promise<Result<RetrospectiveEntry>>;
  deleteRetrospectiveEntry(actor: Actor, entryId: number): Promise<Result<Record<string, never>>>;
};

function toEntry(row: RetrospectiveEntryRow, actor: Actor, isMember: boolean): RetrospectiveEntry {
  return {
    id: row.id,
    heading: row.heading,
    text: row.text,
    author: row.author,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    canChange: isMember && row.authorId === actor.id,
  };
}

export function createRetrospectiveServices(repositories: Repositories): RetrospectiveServices {
  const { retrospectives, projects, sprints, transaction } = repositories;
  const { isAdministrator } = createAdministratorAccess(repositories);

  const roleFor = async (tx: Tx, actor: Actor, projectId: number) => roleIn(await projects.findRowById(tx, projectId), actor);

  // * An entry only ever belongs to an active or closed Sprint, so its state needs no second check here.
  async function findOwnEntry(tx: Tx, actor: Actor, entryId: number): Promise<Result<RetrospectiveEntryRow>> {
    const row = await retrospectives.findById(tx, entryId);
    if (!row) return refuse("NotFound");
    if (row.authorId !== actor.id) return refuse("NotEntryAuthor");
    if (!(await roleFor(tx, actor, row.sprint.projectId))) return refuse("NotProjectMember");
    return ok(row);
  }

  return {
    showRetrospective: (actor, projectId, sprintId) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const member = roleIn(project, actor) !== undefined;
        if (!member && !(await isAdministrator(tx, actor))) return refuse("NotProjectMember");

        const listed = await retrospectives.listSprints(tx, projectId);
        let sprint = listed[0] ?? null;
        if (sprintId !== undefined) {
          const asked = await sprints.findRecordById(tx, sprintId);
          if (asked?.projectId !== projectId) return refuse("NotFound");
          if (asked.state === "planned") return refuse("SprintNotStarted");
          sprint = { id: asked.id, name: asked.name, state: asked.state };
        }
        const rows = sprint ? await retrospectives.list(tx, sprint.id) : [];
        return ok({ sprints: listed, sprint, canAdd: member && sprint !== null, entries: rows.map((row) => toEntry(row, actor, member)) });
      }),

    addRetrospectiveEntry: (actor, sprintId, input, now) =>
      transaction(async (tx) => {
        const sprint = await sprints.findRecordById(tx, sprintId);
        if (!sprint) return refuse("NotFound");
        if (!(await roleFor(tx, actor, sprint.projectId))) return refuse("NotProjectMember");
        if (sprint.state === "planned") return refuse("SprintNotStarted");
        const text = trimmedText(input.text);
        if (!text) return refuse("InvalidRetrospectiveEntry");

        const row = await retrospectives.create(tx, { sprintId, heading: input.heading, text, authorId: actor.id, createdAt: now });
        return ok(toEntry(row, actor, true));
      }),

    editRetrospectiveEntry: (actor, entryId, input, now) =>
      transaction(async (tx) => {
        const found = await findOwnEntry(tx, actor, entryId);
        if (!found.ok) return found;
        const text = trimmedText(input.text);
        if (!text) return refuse("InvalidRetrospectiveEntry");

        return ok(toEntry(await retrospectives.update(tx, entryId, { text, editedAt: now }), actor, true));
      }),

    deleteRetrospectiveEntry: (actor, entryId) =>
      transaction(async (tx) => {
        const found = await findOwnEntry(tx, actor, entryId);
        if (!found.ok) return found;
        await retrospectives.delete(tx, entryId);
        return ok({});
      }),
  };
}
