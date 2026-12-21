import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Notification, type Notifications } from "@nak/shared";
import { Button } from "@/components/ui/button";
import { callApi, notificationsQuery, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BackToHome } from "@/pages/BackToHome";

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

function Destination({ notification, onOpen }: { notification: Notification; onOpen: () => void }) {
  const text = notificationText(notification);
  if (notification.workItem) {
    return (
      <Link to="/work-items/$key" params={{ key: notification.workItem.key }} className="underline" onClick={onOpen}>
        {text}
      </Link>
    );
  }
  if (notification.sprint) {
    return (
      <Link to="/projects/$projectId" params={{ projectId: String(notification.sprint.projectId) }} className="underline" onClick={onOpen}>
        {text}
      </Link>
    );
  }
  return <span>{text}</span>;
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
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
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        <BackToHome />
        <p role="alert">{loadError instanceof RefusalError ? refusalMessage(loadError.refusal) : "Notifications could not be loaded."}</p>
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Notifications</h1>
        <BackToHome />
      </header>

      <div className="flex items-center justify-between text-sm">
        <p>{data.unreadCount === 0 ? "You have no unread notifications." : `${data.unreadCount} unread`}</p>
        <Button variant="outline" disabled={data.unreadCount === 0 || readAll.isPending} onClick={() => readAll.mutate()}>
          Mark all as read
        </Button>
      </div>

      {data.notifications.length === 0 ? (
        <p className="text-sm">Nothing has happened yet.</p>
      ) : (
        <ul className="divide-y rounded-md border text-sm">
          {data.notifications.map((notification) => (
            <li key={notification.id} className="flex items-center justify-between gap-3 p-3">
              <div className="space-y-1">
                <p className={notification.read ? "text-muted-foreground" : "font-medium"}>
                  <Destination notification={notification} onOpen={() => !notification.read && readOne.mutate(notification.id)} />
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(notification.createdAt).toLocaleString()}
                  {notification.read ? "" : " (unread)"}
                </p>
              </div>
              {!notification.read && (
                <Button variant="outline" disabled={readOne.isPending} onClick={() => readOne.mutate(notification.id)}>
                  Mark as read
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
