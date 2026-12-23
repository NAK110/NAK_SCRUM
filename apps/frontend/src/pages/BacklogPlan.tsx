import { Plus } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { TypeIcon } from "@/components/TypeIcon";
import { Card } from "@/components/ui/card";
import { pointsLabel } from "@/lib/labels";
import { shortDate } from "@/lib/phnom-penh-time";
import { DragRow, DropGroup, EpicTag, groupTotal, KeyLink, missingText, Points, RowMenu, type BacklogActions, type Group, type Row } from "@/pages/BacklogParts";

function PlanCard({ row, index, group, actions }: { row: Row; index: number; group: Group; actions: BacklogActions }) {
  return (
    <DragRow row={row} group={group} index={index} actions={actions} className="group/row">
      <Card size="sm" className="flex-row items-start gap-2 px-2.5 py-2.5 shadow-xs group-hover/row:ring-primary/40">
      <span className="pt-0.5">
        <TypeIcon type={row.type} />
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-pretty wrap-anywhere">{row.title}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <KeyLink itemKey={row.key} open={actions.open} />
          {row.backlog ? (
            <>
              <EpicTag title={actions.epicTitles.get(row.backlog.epicKey ?? "")} />
              {!row.backlog.ready && <span className="text-amber-700 dark:text-amber-300">{missingText(row.backlog.missing)}</span>}
            </>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5 wrap-anywhere">
              <Avatar name={row.assignee?.name ?? null} className="size-5" />
              {row.assignee?.name ?? "Not assigned"}
            </span>
          )}
        </div>
      </div>
      <Points value={row.storyPoints} />
      <RowMenu row={row} group={group} actions={actions} />
      </Card>
    </DragRow>
  );
}

function QuickAdd({ pending, onAdd }: { pending: boolean; onAdd: (title: string) => Promise<unknown> }) {
  const [title, setTitle] = useState("");
  return (
    <form
      className="mt-2 flex items-center gap-2 rounded-lg border border-dashed bg-card px-2.5 focus-within:border-ring"
      onSubmit={(event) => {
        event.preventDefault();
        // * The title is kept until the Story is saved, so a failed save loses nothing.
        if (title.trim() && !pending) onAdd(title.trim()).then(() => setTitle(""), () => {});
      }}
    >
      <Plus aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <input aria-label="New Story title" placeholder="Add a Story and press Enter" maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none" />
    </form>
  );
}

export function BacklogPlan({ groups, actions, quickAdd }: { groups: Group[]; actions: BacklogActions; quickAdd: { pending: boolean; onAdd: (title: string) => Promise<unknown> } | null }) {
  const sprints = groups.filter((group) => group.sprint);
  const backlog = groups.find((group) => !group.sprint)!;

  return (
    <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <DropGroup group={backlog} className="flex min-w-0 flex-col rounded-xl bg-muted p-3 lg:min-h-0">
        <h2 className="mb-2 text-sm font-semibold">
          Backlog{" "}
          <span className="font-normal text-muted-foreground">
            {backlog.rows.length === 1 ? "1 item" : `${backlog.rows.length} items`}, {pointsLabel(groupTotal(backlog))}
          </span>
        </h2>
        {backlog.rows.length === 0 ? (
          <p className="flex-1 text-sm text-muted-foreground">{actions.isFiltered ? "No Story or Bug matches the search and filters." : "The Backlog has no Stories or Bugs yet."}</p>
        ) : (
          <ol aria-label="Backlog" className="space-y-2 p-0.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {backlog.rows.map((row, index) => (
              <PlanCard key={row.key} row={row} index={index} group={backlog} actions={actions} />
            ))}
          </ol>
        )}
        {quickAdd && <QuickAdd {...quickAdd} />}
      </DropGroup>

      <div className="min-w-0 space-y-3 lg:min-h-0 lg:overflow-y-auto">
        {sprints.length === 0 && <p className="text-sm text-muted-foreground">No Sprint is planned. Create one on the Sprints page.</p>}
        {sprints.map((group) => (
          <DropGroup key={group.sprint!.id} group={group} aria-label={group.sprint!.name} className="rounded-xl border-2 border-dashed p-3">
            <div className="mb-2 flex flex-wrap items-baseline gap-2 text-sm wrap-anywhere">
              <h2 className="min-w-0 font-semibold">{group.sprint!.name}</h2>
              <span className="text-muted-foreground">
                {shortDate(group.sprint!.startDate)} to {shortDate(group.sprint!.endDate)}
              </span>
              <span className="ml-auto font-semibold tabular-nums">{pointsLabel(groupTotal(group))}</span>
            </div>
            {group.rows.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground">No Stories or Bugs in this Sprint yet.</p>
            ) : (
              <ul aria-label={`Items in ${group.sprint!.name}`} className="space-y-2">
                {group.rows.map((row, index) => (
                  <PlanCard key={row.key} row={row} index={index} group={group} actions={actions} />
                ))}
              </ul>
            )}
          </DropGroup>
        ))}
      </div>
    </div>
  );
}
