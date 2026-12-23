import type { HistoryEntry } from "@nak/shared";
import { pointsLabel, statusLabels } from "@/lib/labels";
import { priorityLabels } from "@/pages/BugForm";
import { phnomPenhTime } from "@/lib/phnom-penh-time";

export function ShownValue({ value, isPriority = false }: { value: unknown; isPriority?: boolean }) {
  if (value === null || value === undefined) return <span>None</span>;
  if (typeof value === "string") {
    const label = isPriority ? priorityLabels[value as keyof typeof priorityLabels] : undefined;
    return <span className="whitespace-pre-wrap">{label ?? (value || "(empty)")}</span>;
  }
  if (typeof value === "number") return <span>{value}</span>;
  if (Array.isArray(value)) {
    return value.length === 0 ? (
      <span>(none)</span>
    ) : (
      <ol className="list-decimal pl-4">
        {value.map((item, index) => (
          <li key={index}>{String(item)}</li>
        ))}
      </ol>
    );
  }
  const fields = Object.entries(value as Record<string, unknown>).filter(
    ([, field]) => field !== undefined && field !== null && field !== "",
  );
  return (
    <div className="space-y-1">
      {fields.map(([name, field]) => (
        <div key={name}>
          <ShownValue value={field} />
        </div>
      ))}
    </div>
  );
}


type Dates = { startDate: string; dueDate: string } | null;

// * The history stores an Assignee as { id, name } and a Timeline as two dates. A reader wants a name and a date range.
function shownFor(kind: HistoryEntry["kind"], value: unknown): unknown {
  if (kind === "assignee_changed") return (value as { name: string } | null)?.name ?? null;
  if (kind === "timeline_changed") {
    const dates = value as Dates;
    return dates ? `${dates.startDate} to ${dates.dueDate}` : null;
  }
  if (kind === "scope_added" || kind === "scope_removed") {
    const change = value as { sprintName: string; storyPoints: number | null } | null;
    return change && `${change.sprintName}, ${change.storyPoints === null ? "no points" : pointsLabel(change.storyPoints)}`;
  }
  if (kind === "status_changed") {
    const change = value as { status: string; sprint: { name: string } | null } | null;
    return change && `${statusLabels[change.status as keyof typeof statusLabels] ?? change.status}${change.sprint ? ` in ${change.sprint.name}` : ""}`;
  }
  if (kind === "carried_over") {
    const change = value as { sprint: { name: string } | null } | null;
    return change && (change.sprint ? change.sprint.name : "The top of the Backlog");
  }
  if (kind === "blocked" || kind === "unblocked") return (value as { reason: string } | null)?.reason ?? null;
  return value;
}

export function HistorySection({ history, itemName }: { history: HistoryEntry[]; itemName: "Story" | "Task" | "Epic" | "Bug" }) {
  const changeLabels: Record<HistoryEntry["kind"], string> = {
    created: itemName === "Bug" ? "Reported the Bug" : `Created the ${itemName}`,
    title_changed: "Changed the title",
    description_changed: "Changed the description",
    acceptance_criteria_changed: "Changed the acceptance criteria",
    epic_changed: "Changed the Epic",
    steps_to_reproduce_changed: "Changed the steps to reproduce",
    priority_changed: "Changed the Priority",
    story_points_changed: "Changed the Story Points",
    assignee_changed: "Changed the Assignee",
    timeline_changed: "Changed the Timeline",
    scope_added: "Added to the Sprint after it started",
    scope_removed: "Removed from the Sprint after it started",
    archived: `Archived the ${itemName}`,
    status_changed: "Changed the Status",
    carried_over: "Carried over when the Sprint closed",
    blocked: "Marked as Blocked",
    unblocked: "Removed the Blocked mark",
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Times are in Phnom Penh time.</p>
      <ol className="space-y-4 border-l pl-4 text-sm">
        {[...history].reverse().map((entry) => {
          const isPriority = entry.kind === "priority_changed";
          const before = shownFor(entry.kind, entry.oldValue);
          const after = shownFor(entry.kind, entry.newValue);
          return (
            <li key={entry.id} className="space-y-1">
              <p>
                <span className="font-medium">{entry.actor.name}</span> {changeLabels[entry.kind]}{" "}
                <time dateTime={entry.occurredAt} className="text-muted-foreground">
                  {phnomPenhTime.format(new Date(entry.occurredAt))}
                </time>
              </p>
              {(before ?? after) != null && (
                <dl className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-2">
                  <dt className="text-muted-foreground">Old</dt>
                  <dd>
                    <ShownValue value={before} isPriority={isPriority} />
                  </dd>
                  <dt className="text-muted-foreground">New</dt>
                  <dd>
                    <ShownValue value={after} isPriority={isPriority} />
                  </dd>
                </dl>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
