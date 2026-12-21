import type { Repositories } from "../repositories";
import { createNotifier, dailyOnceKey, type NotificationDraft } from "./notifier";
import { todayInPhnomPenh } from "./my-work";

export type DailyReminderServices = {
  // * Creates the "due tomorrow", "overdue", and "Sprint has passed its end date" notifications for the Phnom Penh day that `now` falls in. It acts for no one and needs no sign-in. Each reminder has a once key that includes the day, so a second run on the same day adds nothing.
  sendDailyReminders(now: Date): Promise<{ day: string; reminders: number }>;
};

const dayInMilliseconds = 24 * 60 * 60 * 1000;

export function createDailyReminderServices(repositories: Repositories): DailyReminderServices {
  const { reminders, sprints, transaction } = repositories;
  const { notify } = createNotifier(repositories);

  return {
    sendDailyReminders: (now) =>
      transaction(async (tx) => {
        const today = todayInPhnomPenh(now);
        const tomorrow = todayInPhnomPenh(new Date(now.getTime() + dayInMilliseconds));
        const drafts: NotificationDraft[] = [];

        for (const item of await reminders.listOpenWithDueDateUpTo(tx, tomorrow)) {
          if (item.dueDate === tomorrow) {
            if (!item.assigneeActive) continue;
            drafts.push({ recipientId: item.assigneeId, kind: "due_tomorrow", workItemId: item.id, onceKey: dailyOnceKey("due_tomorrow", item.assigneeId, item.id, today) });
          } else if (item.dueDate < today) {
            const recipients = [item.assigneeActive ? item.assigneeId : null, item.scrumMasterId].filter((id) => id !== null);
            for (const recipientId of recipients) {
              drafts.push({ recipientId, kind: "overdue", workItemId: item.id, onceKey: dailyOnceKey("overdue", recipientId, item.id, today) });
            }
          }
        }

        for (const sprint of await sprints.listActivePastEnd(tx, today)) {
          if (sprint.scrumMasterId === null) continue;
          drafts.push({ recipientId: sprint.scrumMasterId, kind: "sprint_past_end", sprintId: sprint.id, onceKey: dailyOnceKey("sprint_past_end", sprint.scrumMasterId, sprint.id, today) });
        }

        await notify(tx, null, drafts, now);
        return { day: today, reminders: drafts.length };
      }),
  };
}
