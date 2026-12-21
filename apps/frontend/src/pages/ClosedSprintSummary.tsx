import { Link } from "@tanstack/react-router";
import type { ClosedSprintItem, Sprint } from "@nak/shared";
import { Badge } from "@/components/ui/badge";

const statusNames = { to_do: "To Do", in_progress: "In Progress", in_review: "In Review", done: "Done" } as const;

function destinationText(item: ClosedSprintItem) {
  if (item.destination === "backlog") return "Sent to the Backlog";
  if (item.destination === "sprint") return `Carried to ${item.destinationSprint?.name ?? "another Sprint"}`;
  return "";
}

function ClosedItemList({ label, items }: { label: string; items: ClosedSprintItem[] }) {
  return (
    <ul aria-label={label} className="divide-y rounded-md border">
      {items.map((item) => (
        <li key={item.key} className="flex flex-wrap items-center gap-2 p-2">
          <Badge variant="outline">{item.type === "story" ? "Story" : "Bug"}</Badge>
          <Link to="/work-items/$key" params={{ key: item.key }} className="underline">
            {item.key}
          </Link>
          <span className="grow">{item.title}</span>
          <span>{statusNames[item.statusAtClose]} at closing</span>
          <Badge variant="outline">{item.storyPoints === null ? "Not estimated" : `${item.storyPoints} points`}</Badge>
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
        Closed on {closing.closedAt.slice(0, 10)}. Accepted Story Points: {closing.acceptedStoryPoints}.
      </p>
      <h4 className="font-medium">Finished items</h4>
      {closing.finished.length === 0 ? <p className="text-muted-foreground">No item was finished.</p> : <ClosedItemList label={`Finished items in ${sprint.name}`} items={closing.finished} />}
      <h4 className="font-medium">Unfinished items</h4>
      {closing.unfinished.length === 0 ? (
        <p className="text-muted-foreground">No item was left unfinished.</p>
      ) : (
        <ClosedItemList label={`Unfinished items in ${sprint.name}`} items={closing.unfinished} />
      )}
    </div>
  );
}
