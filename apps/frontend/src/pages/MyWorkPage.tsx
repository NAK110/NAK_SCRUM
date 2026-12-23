import type { MyWorkItem } from "@nak/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/PageHeader";
import { TypeIcon } from "@/components/TypeIcon";
import { Card } from "@/components/ui/card";
import { myWorkQuery } from "@/lib/api";
import { statusLabels } from "@/lib/labels";
import { daysBetween, phnomPenhToday, shortDate } from "@/lib/phnom-penh-time";
import { failureMessage } from "@/lib/refusal-messages";
import { statusTones } from "@/lib/status-tones";
import { cn } from "@/lib/utils";
import { BlockedMark, OverdueMark } from "@/pages/WorkMarks";

const groupNames = ["Overdue and Blocked", "Due soon", "Later", "Done"] as const;

// * The order of the checks is the rule from issue #27: an item goes in the first group that fits.
// ! GET /api/my-work leaves out Done items, so the Done group stays empty and hidden until the server returns them.
function groupOf(item: MyWorkItem): (typeof groupNames)[number] {
  if (item.status === "done") return "Done";
  if (item.overdue || item.blockedReason !== null) return "Overdue and Blocked";
  // * Due soon is today or tomorrow (GLOSSARY.md). An earlier date is Overdue and has already been grouped.
  if (item.dueDate !== null && daysBetween(phnomPenhToday(), item.dueDate) <= 1) return "Due soon";
  return "Later";
}

export function MyWorkPage() {
  const { data, error: loadError } = useQuery({ ...myWorkQuery, retry: false });

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <PageHeader title="My Work" />
      {loadError ? (
        <p role="alert">{failureMessage(loadError, "My Work could not be loaded.")}</p>
      ) : !data ? null : data.items.length === 0 ? (
        <p className="text-sm">Nothing is assigned to you in an active Sprint.</p>
      ) : (
        groupNames.map((name) => <Group key={name} name={name} items={data.items.filter((item) => groupOf(item) === name)} />)
      )}
    </div>
  );
}

function Group({ name, items }: { name: string; items: MyWorkItem[] }) {
  if (items.length === 0) return null;

  return (
    <section aria-label={name} className="space-y-2">
      <h2 className="font-semibold">
        {name} <span className="font-normal text-muted-foreground">{items.length}</span>
      </h2>
      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.key}>
              <Row item={item} />
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

function Row({ item }: { item: MyWorkItem }) {
  return (
    <Link to="/work-items/$key" params={{ key: item.key }} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-muted">
      <TypeIcon type={item.type} />
      <div className="min-w-48 flex-1 space-y-1 wrap-anywhere">
        <p>
          <span className="mr-2 text-muted-foreground tabular-nums">{item.key}</span>
          <span className="font-medium">{item.title}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          {item.project.name} · {item.sprint.name}
          {item.storyKey && ` · in ${item.storyKey}`}
        </p>
        {item.blockedReason !== null && (
          <p className="text-xs">
            <BlockedMark reason={item.blockedReason} />
          </p>
        )}
      </div>
      <span className="flex w-28 items-center gap-2">
        <span aria-hidden className={cn("size-2 rounded-full", statusTones[item.status].dot)} />
        {statusLabels[item.status]}
      </span>
      <span className="flex w-36 items-center justify-end gap-2 tabular-nums">
        {item.overdue && <OverdueMark />}
        {item.dueDate === null ? "No due date" : shortDate(item.dueDate)}
      </span>
    </Link>
  );
}
