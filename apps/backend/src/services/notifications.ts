import type { Notifications } from "@nak/shared";
import type { NotificationRow, Repositories, Tx } from "../repositories";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";

export type NotificationServices = {
  listNotifications(actor: Actor): Promise<Result<Notifications>>;
  markNotificationRead(actor: Actor, id: number, now: Date): Promise<Result<Notifications>>;
  markAllNotificationsRead(actor: Actor, now: Date): Promise<Result<Notifications>>;
};

const toNotification = (row: NotificationRow) => ({
  id: row.id,
  kind: row.kind,
  actor: row.actor,
  workItem: row.workItem && { key: `${row.workItem.project.key}-${row.workItem.number}`, title: row.workItem.title },
  sprint: row.sprint,
  createdAt: row.createdAt.toISOString(),
  read: row.readAt !== null,
});

export function createNotificationServices({ notifications, transaction }: Pick<Repositories, "notifications" | "transaction">): NotificationServices {
  async function show(tx: Tx, actor: Actor): Promise<Result<Notifications>> {
    const [rows, unreadCount] = await Promise.all([notifications.listFor(tx, actor.id), notifications.countUnread(tx, actor.id)]);
    return ok({ unreadCount, notifications: rows.map(toNotification) });
  }

  return {
    listNotifications: (actor) => transaction((tx) => show(tx, actor)),

    markNotificationRead: (actor, id, now) =>
      transaction(async (tx) => {
        if (!(await notifications.markRead(tx, id, actor.id, now))) return refuse("NotFound");
        return show(tx, actor);
      }),

    markAllNotificationsRead: (actor, now) =>
      transaction(async (tx) => {
        await notifications.markAllRead(tx, actor.id, now);
        return show(tx, actor);
      }),
  };
}
