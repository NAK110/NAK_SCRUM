import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Notification, type NotificationKind, type Notifications } from "@nak/shared";
import { AtSign, Check, Clock, OctagonAlert, Pencil, Send, Undo2, UserPlus, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { callApi, notificationsQuery } from "@/lib/api";
import { phnomPenhDate, phnomPenhTime, phnomPenhToday, shortDate } from "@/lib/phnom-penh-time";
import { failureMessage } from "@/lib/refusal-messages";
import { cn } from "@/lib/utils";

const icons: Record<NotificationKind, LucideIcon> = {
  assigned: UserPlus,
  story_content_changed: Pencil,
  story_edited: Pencil,
  mentioned: AtSign,
  in_review: Send,
  accepted: Check,
  sent_back: Undo2,
  blocked: OctagonAlert,
  due_tomorrow: Clock,
  overdue: Clock,
  sprint_past_end: Clock,
};

export function notificationText(notification: Notification): string {
  const who = notification.actor?.name ?? "Someone";
  const key = notification.workItem?.key ?? "An item";
  switch (notification.kind) {
    case "assigned":
      return `${who} assigned ${key} to you.`;
    case "story_content_changed":
      return `${who} changed the description or acceptance criteria of ${key}.`;
    case "story_edited":
      return `${who} edited ${key} in the active Sprint.`;
    case "mentioned":
      return `${who} mentioned you in a comment on ${key}.`;
    case "in_review":
      return `${who} moved ${key} to In Review.`;
    case "accepted":
      return `${who} accepted ${key}.`;
    case "sent_back":
      return `${who} sent ${key} back to In Progress.`;
    case "blocked":
      return `${who} marked ${key} as Blocked.`;
    case "due_tomorrow":
      return `${key} is due tomorrow.`;
    case "overdue":
      return `${key} is overdue.`;
    case "sprint_past_end":
      return `${notification.sprint?.name ?? "A Sprint"} has passed its end date.`;
  }
}

const linkClass = "min-w-0 flex-1 wrap-anywhere hover:underline";

function Destination({ notification, onOpen, children }: { notification: Notification; onOpen: () => void; children: ReactNode }) {
  if (notification.workItem) {
    return (
      <Link to="/work-items/$key" params={{ key: notification.workItem.key }} className={linkClass} onClick={onOpen}>
        {children}
      </Link>
    );
  }
  if (notification.sprint) {
    return (
      <Link to="/projects/$projectId/sprints" params={{ projectId: String(notification.sprint.projectId) }} className={linkClass} onClick={onOpen}>
        {children}
      </Link>
    );
  }
  return <span className="min-w-0 flex-1 wrap-anywhere">{children}</span>;
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const { data, error: loadError } = useQuery({ ...notificationsQuery, retry: false });

  const shown = (updated: Notifications) => queryClient.setQueryData(notificationsQuery.queryKey, updated);
  const readOne = useMutation({
    mutationFn: (id: number) => callApi(apiContract.readNotification, { id }),
    onSuccess: shown,
  });
  const readAll = useMutation({
    mutationFn: () => callApi(apiContract.readAllNotifications),
    onSuccess: shown,
  });

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <PageHeader title="Notifications" />
        <p role="alert">{failureMessage(loadError, "Notifications could not be loaded.")}</p>
      </div>
    );
  }
  if (!data) return null;

  const listed = data.notifications.filter((each) => !onlyUnread || !each.read);
  const today = phnomPenhToday();
  const isToday = (each: Notification) => phnomPenhDate(new Date(each.createdAt)) === today;
  const days = [
    { name: "Today", here: listed.filter(isToday) },
    { name: "Earlier", here: listed.filter((each) => !isToday(each)) },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <PageHeader
        title="Notifications"
        actions={
          <>
            {[false, true].map((value) => (
              <Button key={String(value)} variant="outline" aria-pressed={onlyUnread === value} className="bg-card aria-pressed:border-primary aria-pressed:text-primary" onClick={() => setOnlyUnread(value)}>
                {value ? `Unread ${data.unreadCount}` : "All"}
              </Button>
            ))}
            <Button variant="ghost" disabled={data.unreadCount === 0 || readAll.isPending} onClick={() => readAll.mutate()}>
              Mark all as read
            </Button>
          </>
        }
      />

      {data.notifications.length === 0 ? (
        <p>Nothing has happened yet.</p>
      ) : (
        listed.length === 0 && <p>{data.unreadCount === 0 ? "You have no unread notifications." : "Your unread notifications are older than the ones listed here."}</p>
      )}

      {days.map(
        ({ name, here }) =>
          here.length > 0 && (
            <section key={name} aria-labelledby={`notifications-${name}`} className="space-y-2">
              <h2 id={`notifications-${name}`} className="font-semibold">
                {name}
              </h2>
              <Card className="gap-0 py-0">
                <ul className="divide-y">
                  {here.map((notification) => {
                    const Icon = icons[notification.kind];
                    const created = new Date(notification.createdAt);
                    const time = phnomPenhTime.format(created).slice(-5);
                    return (
                      <li key={notification.id} className={cn("flex items-center gap-3 px-4 py-3", !notification.read && "bg-primary/5")}>
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
                          <Icon className="size-4" aria-hidden />
                        </span>
                        <Destination notification={notification} onOpen={() => !notification.read && readOne.mutate(notification.id)}>
                          <span className={cn("block", !notification.read && "font-medium")}>{notificationText(notification)}</span>
                          <span className="block text-xs text-muted-foreground">
                            {notification.workItem && `${notification.workItem.title} · `}
                            {name === "Today" ? time : `${shortDate(phnomPenhDate(created))}, ${time}`}
                          </span>
                        </Destination>
                        {!notification.read && (
                          <Button variant="ghost" size="icon" title="Mark as read" aria-label="Mark as read" disabled={readOne.isPending} onClick={() => readOne.mutate(notification.id)}>
                            <span className="size-2 rounded-full bg-primary" />
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ),
      )}
    </div>
  );
}
