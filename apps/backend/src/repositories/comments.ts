import type { Tx } from "../db";

export type CommentRow = {
  id: number;
  workItemId: number;
  authorId: number;
  body: string;
  createdAt: Date;
  editedAt: Date | null;
  author: { id: number; name: string };
  mentions: { person: { id: number; name: string } }[];
  workItem: { project: { id: number } };
};

const withDetails = {
  author: { select: { id: true, name: true } },
  mentions: {
    orderBy: { personId: "asc" as const },
    select: { person: { select: { id: true, name: true } } },
  },
  workItem: { select: { project: { select: { id: true } } } },
};

export const commentsRepository = {
  listForWorkItem(tx: Tx, workItemId: number): Promise<CommentRow[]> {
    return tx.comment.findMany({ where: { workItemId }, orderBy: { id: "asc" }, include: withDetails });
  },

  findById(tx: Tx, id: number): Promise<CommentRow | null> {
    return tx.comment.findUnique({ where: { id }, include: withDetails });
  },

  async listMentionable(tx: Tx, projectId: number): Promise<{ id: number; name: string }[]> {
    const members = await tx.membership.findMany({
      where: { projectId, removedAt: null, person: { deactivatedAt: null } },
      orderBy: { id: "asc" },
      select: { person: { select: { id: true, name: true } } },
    });
    return members.map((member) => member.person);
  },

  async create(
    tx: Tx,
    data: { workItemId: number; authorId: number; body: string; createdAt: Date },
  ): Promise<number> {
    return (await tx.comment.create({ data, select: { id: true } })).id;
  },

  async update(tx: Tx, id: number, changes: { body: string; editedAt: Date }): Promise<void> {
    await tx.comment.update({ where: { id }, data: changes });
  },

  async replaceMentions(tx: Tx, commentId: number, personIds: number[]): Promise<void> {
    await tx.mention.deleteMany({ where: { commentId } });
    await tx.mention.createMany({ data: personIds.map((personId) => ({ commentId, personId })) });
  },
};
