import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { notificationsQuery } from "@/lib/api";

export function NotificationsLink() {
  const { data } = useQuery({ ...notificationsQuery, retry: false });
  const unread = data?.unreadCount ?? 0;

  return (
    <Link to="/notifications" className="flex items-center gap-1 text-sm underline">
      Notifications
      {unread > 0 && (
        <span aria-label={`${unread} unread`} className="rounded-full bg-red-600 px-1.5 text-xs font-medium text-white no-underline">
          {unread}
        </span>
      )}
    </Link>
  );
}
