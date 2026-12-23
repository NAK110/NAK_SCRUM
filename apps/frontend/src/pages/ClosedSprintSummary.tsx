import { Link } from "@tanstack/react-router";
import type { ClosedSprintItem, Sprint } from "@nak/shared";
import { TypeIcon } from "@/components/TypeIcon";
import { Badge } from "@/components/ui/badge";
import { pointsLabel, statusLabels } from "@/lib/labels";
import { shortDate } from "@/lib/phnom-penh-time";

function destinationText(item: ClosedSprintItem) {
  if (item.destination === "backlog") return "Sent to the Backlog";
  if (item.destination === "sprint") return `Carried to ${item.destinationSprint?.name ?? "another Sprint"}`;
  return "";
}

function ClosedItemList({ label, items }: { label: string; items: ClosedSprintItem[] }) {
  return (
    <ul aria-label={label} className="divide-y rounded-md border">
      {items.map((item) => (
        <li key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-2.5">
          <TypeIcon type={item.type} />
          <Link to="/work-items/$key" params={{ key: item.key }} className="text-muted-foreground hover:underline">
            {item.key}
          </Link>
          <span className="min-w-48 flex-1">{item.title}</span>
          <span>{statusLabels[item.statusAtClose]} at closing</span>
          <Badge variant="secondary">{item.storyPoints === null ? "Not estimated" : pointsLabel(item.storyPoints)}</Badge>
          <span>{item.assignee ? item.assignee.name : "Not assigned"}</span>
          <span>{destinationText(item)}</span>
        </li>
      ))}
    </ul>
  );
}

export function ClosedSprintSummary({ sprint }: { sprint: Sprint }) {
  const { closing } = sprint;
  if (!closing) return null;

  return (
    <div className="space-y-2">
      <p>
        Closed on {shortDate(closing.closedAt.slice(0, 10))}. Accepted Story Points: {closing.acceptedStoryPoints}.
      </p>
      <h3 className="font-medium">Finished items</h3>
      {closing.finished.length === 0 ? <p className="text-muted-foreground">No item was finished.</p> : <ClosedItemList label={`Finished items in ${sprint.name}`} items={closing.finished} />}
      <h3 className="font-medium">Unfinished items</h3>
      {closing.unfinished.length === 0 ? (
        <p className="text-muted-foreground">No item was left unfinished.</p>
      ) : (
        <ClosedItemList label={`Unfinished items in ${sprint.name}`} items={closing.unfinished} />
      )}
    </div>
  );
}
