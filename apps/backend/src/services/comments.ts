import { commentMaxLength, type Comment, type CommentInput, type Comments } from "@nak/shared";
import type { CommentRow, Repositories, Tx } from "../repositories";
import { createAdministratorAccess } from "./access";
import { createNotifier } from "./notifier";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { parseKey } from "./work-item-views";

export type CommentServices = {
  showComments(actor: Actor, key: string): Promise<Result<Comments>>;
  addComment(actor: Actor, key: string, input: CommentInput, now: Date): Promise<Result<Comment>>;
  editComment(actor: Actor, commentId: number, input: CommentInput, now: Date): Promise<Result<Comment>>;
};

function toComment(row: CommentRow, actor: Actor): Comment {
  return {
    id: row.id,
    body: row.body,
    author: row.author,
    createdAt: row.createdAt.toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    mentions: row.mentions.map((mention) => mention.person),
    canEdit: row.authorId === actor.id,
  };
}

// * The trimmed text, or null when it is empty or longer than a comment may be.
export const validText = (text: string) => {
  const trimmed = text.trim();
  return trimmed.length > 0 && trimmed.length <= commentMaxLength ? trimmed : null;
};

// * Writing a comment inside a transaction the caller already holds lets another change, such as sending an item back, save the comment and its own change together.
export function createCommentWriter(repositories: Pick<Repositories, "comments" | "notifications">) {
  const { comments } = repositories;
  const { notify } = createNotifier(repositories);

  async function checkMentions(tx: Tx, projectId: number, mentionIds: number[]): Promise<Result<number[]>> {
    const unique = [...new Set(mentionIds)];
    const mentionable = new Set((await comments.listMentionable(tx, projectId)).map((person) => person.id));
    return unique.every((id) => mentionable.has(id)) ? ok(unique) : refuse("MentionNotProjectMember");
  }

  return {
    // * Refuses before it writes anything, so a caller can run it ahead of its own writes and stop on a refusal.
    async writeComment(tx: Tx, actor: Actor, item: { id: number; project: { id: number } }, input: CommentInput, now: Date): Promise<Result<number>> {
      const body = validText(input.body);
      if (!body) return refuse("InvalidComment");
      const mentions = await checkMentions(tx, item.project.id, input.mentionIds);
      if (!mentions.ok) return mentions;

      const id = await comments.create(tx, { workItemId: item.id, authorId: actor.id, body, createdAt: now });
      await comments.replaceMentions(tx, id, mentions.value);
      await notify(tx, actor.id, mentions.value.map((recipientId) => ({ recipientId, kind: "mentioned", workItemId: item.id })), now);
      return ok(id);
    },

    checkMentions,
  };
}

export function createCommentServices(repositories: Repositories): CommentServices {
  const { workItems, comments, projects, transaction } = repositories;
  const { isAdministrator } = createAdministratorAccess(repositories);
  const { writeComment, checkMentions } = createCommentWriter(repositories);
  const { notify } = createNotifier(repositories);

  const isMember = async (tx: Tx, actor: Actor, projectId: number) => {
    const project = await projects.findRowById(tx, projectId);
    return project?.memberships.some((member) => member.personId === actor.id) ?? false;
  };

  async function findWorkItem(tx: Tx, key: string) {
    const parsed = parseKey(key);
    return parsed ? workItems.findByKey(tx, parsed.projectKey, parsed.number) : null;
  }

  async function reload(tx: Tx, id: number, actor: Actor): Promise<Result<Comment>> {
    const row = await comments.findById(tx, id);
    return row ? ok(toComment(row, actor)) : refuse("NotFound");
  }

  return {
    showComments: (actor, key) =>
      transaction(async (tx) => {
        const item = await findWorkItem(tx, key);
        if (!item) return refuse("NotFound");
        const member = await isMember(tx, actor, item.project.id);
        if (!member && !(await isAdministrator(tx, actor))) return refuse("NotProjectMember");

        const rows = await comments.listForWorkItem(tx, item.id);
        return ok({
          canComment: member,
          mentionable: await comments.listMentionable(tx, item.project.id),
          comments: rows.map((row) => toComment(row, actor)),
        });
      }),

    addComment: (actor, key, input, now) =>
      transaction(async (tx) => {
        const item = await findWorkItem(tx, key);
        if (!item) return refuse("NotFound");
        if (!(await isMember(tx, actor, item.project.id))) return refuse("NotProjectMember");
        const written = await writeComment(tx, actor, item, input, now);
        return written.ok ? reload(tx, written.value, actor) : written;
      }),

    editComment: (actor, commentId, input, now) =>
      transaction(async (tx) => {
        const row = await comments.findById(tx, commentId);
        if (!row) return refuse("NotFound");
        const projectId = row.workItem.project.id;
        if (row.authorId !== actor.id) return refuse("NotCommentAuthor");
        if (!(await isMember(tx, actor, projectId))) return refuse("NotProjectMember");
        const body = validText(input.body);
        if (!body) return refuse("InvalidComment");
        const mentions = await checkMentions(tx, projectId, input.mentionIds);
        if (!mentions.ok) return mentions;

        await comments.update(tx, commentId, { body, editedAt: now });
        await comments.replaceMentions(tx, commentId, mentions.value);
        const alreadyMentioned = new Set(row.mentions.map((mention) => mention.person.id));
        const added = mentions.value.filter((id) => !alreadyMentioned.has(id));
        await notify(tx, actor.id, added.map((recipientId) => ({ recipientId, kind: "mentioned", workItemId: row.workItemId })), now);
        return reload(tx, commentId, actor);
      }),
  };
}
