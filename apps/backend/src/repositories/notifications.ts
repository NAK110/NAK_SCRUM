import type { NotificationKind } from "@nak/shared";
import type { Tx } from "../db";

export type NewNotificationRecord = {
  recipientId: number;
  actorId: number | null;
  workItemId: number | null;
  sprintId: number | null;
  kind: NotificationKind;
  onceKey: string | null;
  createdAt: Date;
};

export type NotificationRow = {
  id: number;
  kind: NotificationKind;
  createdAt: Date;
  readAt: Date | null;
  actor: { id: number; name: string } | null;
  workItem: { number: number; title: string; project: { key: string } } | null;
  sprint: { id: number; name: string; projectId: number } | null;
};

const listLimit = 100;

export const notificationsRepository = {
  // * A repeated onceKey is skipped without an error, so a reminder that runs twice on one day adds nothing the second time and does not abort the transaction.
  async createMany(tx: Tx, records: NewNotificationRecord[]): Promise<void> {
    if (records.length === 0) return;
    await tx.notification.createMany({ data: records, skipDuplicates: true });
  },

  listFor(tx: Tx, recipientId: number): Promise<NotificationRow[]> {
    return tx.notification.findMany({
      where: { recipientId },
      orderBy: { id: "desc" },
      take: listLimit,
      select: {
        id: true,
        kind: true,
        createdAt: true,
        readAt: true,
        actor: { select: { id: true, name: true } },
        workItem: { select: { number: true, title: true, project: { select: { key: true } } } },
        sprint: { select: { id: true, name: true, projectId: true } },
      },
    });
  },

  countUnread(tx: Tx, recipientId: number): Promise<number> {
    return tx.notification.count({ where: { recipientId, readAt: null } });
  },

  // * The recipient is part of the match, so a person can mark only their own notifications. A read one keeps its first read time.
  async markRead(tx: Tx, id: number, recipientId: number, now: Date): Promise<boolean> {
    const own = await tx.notification.count({ where: { id, recipientId } });
    if (own === 0) return false;
    await tx.notification.updateMany({ where: { id, recipientId, readAt: null }, data: { readAt: now } });
    return true;
  },

  async markAllRead(tx: Tx, recipientId: number, now: Date): Promise<void> {
    await tx.notification.updateMany({ where: { recipientId, readAt: null }, data: { readAt: now } });
  },
};
