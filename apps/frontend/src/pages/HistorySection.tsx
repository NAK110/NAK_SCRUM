import type { HistoryEntry } from "@nak/shared";
import { pointsLabel, statusLabels } from "@/lib/labels";
import { priorityLabels } from "@/pages/BugForm";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const cellClass = "whitespace-normal @max-xl:block @max-xl:py-0.5";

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
    <section className="@container space-y-2">
      <h2 className="font-semibold">History</h2>
      {/* * Five columns do not fit a narrow container, so each entry stacks there instead of hiding Old and New behind a sideways scroll. */}
      <Table className="table-fixed @max-xl:block">
        <TableHeader className="@max-xl:sr-only">
          <TableRow>
            <TableHead className="w-[18%]">When</TableHead>
            <TableHead className="w-[14%]">Who</TableHead>
            <TableHead className="w-[22%]">Change</TableHead>
            <TableHead>Old</TableHead>
            <TableHead>New</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="@max-xl:block">
          {[...history].reverse().map((entry) => (
            <TableRow key={entry.id} className="@max-xl:block @max-xl:py-2">
              <TableCell className={cellClass}>{new Date(entry.occurredAt).toLocaleString()}</TableCell>
              <TableCell className={cellClass}>{entry.actor.name}</TableCell>
              <TableCell className={cellClass}>{changeLabels[entry.kind]}</TableCell>
              <TableCell className={cellClass}>
                <span className="font-medium @xl:hidden">Old: </span>
                <ShownValue value={shownFor(entry.kind, entry.oldValue)} isPriority={entry.kind === "priority_changed"} />
              </TableCell>
              <TableCell className={cellClass}>
                <span className="font-medium @xl:hidden">New: </span>
                <ShownValue value={shownFor(entry.kind, entry.newValue)} isPriority={entry.kind === "priority_changed"} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
