import { Link } from "@tanstack/react-router";
import type { Backlog } from "@nak/shared";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { TypeIcon } from "@/components/TypeIcon";
import { Badge } from "@/components/ui/badge";
import { pointsLabel } from "@/lib/labels";
import { shortDate } from "@/lib/phnom-penh-time";
import { cn } from "@/lib/utils";
import { DragRow, DropGroup, EpicTag, groupTotal, KeyLink, missingText, Points, RowMenu, type BacklogActions, type Group, type Row } from "@/pages/BacklogParts";

const epicColumn = "w-40 shrink-0 @max-2xl:sr-only";
const pointsColumn = "w-11 shrink-0 @max-2xl:w-auto";
const readinessColumn = "w-24 shrink-0 @max-2xl:sr-only";

function Readiness({ backlog }: { backlog: Row["backlog"] }) {
  if (!backlog) return null;
  const { ready, missing } = backlog;
  return (
    <span title={ready ? undefined : missingText(missing)} className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
      <span aria-hidden="true" className={cn("size-2 rounded-full", ready ? "bg-emerald-500" : "border border-amber-500")} />
      {ready ? "Ready" : "Not Ready"}
      {!ready && <span className="sr-only">{missingText(missing)}</span>}
    </span>
  );
}

function GroupSection({ group, actions, emptyText }: { group: Group; actions: BacklogActions; emptyText: string }) {
  const [expanded, setExpanded] = useState(true);
  const { sprint, rows } = group;
  const name = sprint?.name ?? "Backlog";
  const List = sprint ? "ul" : "ol";

  return (
    <DropGroup group={group} aria-label={sprint ? name : undefined} className="border-b last:border-b-0">
      <div className="flex flex-wrap items-center gap-2 bg-muted/60 px-3 py-2 wrap-anywhere">
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="flex min-w-0 items-center gap-2 text-left">
          <ChevronRight aria-hidden="true" className={cn("size-4 shrink-0 transition-transform duration-150 ease-out", expanded && "rotate-90")} />
          <h2 className="min-w-0 font-semibold">{name}</h2>
        </button>
        {sprint && (
          <>
            <Badge variant="outline">Planned</Badge>
            <span className="text-muted-foreground">
              {shortDate(sprint.startDate)} to {shortDate(sprint.endDate)}
            </span>
          </>
        )}
        <span className="ml-auto text-muted-foreground tabular-nums">
          {rows.length === 1 ? "1 item" : `${rows.length} items`}, {pointsLabel(groupTotal(group))}
        </span>
        {sprint && (
          <Link to="/projects/$projectId/sprints" params={{ projectId: String(actions.projectId) }} className="underline">
            Manage in Sprints
          </Link>
        )}
      </div>
      {expanded &&
        (rows.length === 0 ? (
          <p className="px-3 py-3 text-muted-foreground">{emptyText}</p>
        ) : (
          <List aria-label={sprint ? `Items in ${name}` : "Backlog"}>
            {rows.map((row, index) => (
              <DragRow key={row.key} row={row} group={group} index={index} actions={actions} className="flex min-h-10 items-center gap-3 border-t px-3 py-1.5 hover:bg-primary/5">
                <TypeIcon type={row.type} />
                <span className="w-20 shrink-0 @max-2xl:w-auto">
                  <KeyLink itemKey={row.key} open={actions.open} />
                </span>
                <span className="min-w-0 flex-1 wrap-anywhere">{row.title}</span>
                <span className={epicColumn}>
                  <EpicTag title={actions.epicTitles.get(row.backlog?.epicKey ?? "")} />
                </span>
                <span className={pointsColumn}>
                  <Points value={row.storyPoints} />
                </span>
                <span className={readinessColumn}>
                  <Readiness backlog={row.backlog} />
                </span>
                <span className="w-6 shrink-0" title={row.assignee?.name}>
                  {row.assignee && (
                    <>
                      <Avatar name={row.assignee.name} />
                      <span className="sr-only">{row.assignee.name}</span>
                    </>
                  )}
                </span>
                <RowMenu row={row} group={group} actions={actions} />
              </DragRow>
            ))}
          </List>
        ))}
    </DropGroup>
  );
}

export function BacklogList({ groups, epics, actions }: { groups: Group[]; epics: Backlog["epics"]; actions: BacklogActions }) {
  return (
    <div className="space-y-6">
      <div className="@container overflow-hidden rounded-lg border bg-card text-sm">
        <div aria-hidden="true" className="flex items-center gap-3 border-b px-3 py-2 text-xs font-medium text-muted-foreground @max-2xl:hidden">
          <span className="w-4 shrink-0" />
          <span className="w-20 shrink-0">Key</span>
          <span className="flex-1">Title</span>
          <span className={epicColumn}>Epic</span>
          <span className={pointsColumn}>Points</span>
          <span className={readinessColumn}>Readiness</span>
          <span className="w-6 shrink-0" />
          <span className="w-6 shrink-0" />
        </div>
        {groups.map((group) => (
          <GroupSection
            key={group.sprint?.id ?? "backlog"}
            group={group}
            actions={actions}
            emptyText={group.sprint ? "No Stories or Bugs in this Sprint yet." : actions.isFiltered ? "No Story or Bug matches the search and filters." : "The Backlog has no Stories or Bugs yet."}
          />
        ))}
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Epics</h2>
        {epics.length === 0 ? (
          <p className="text-sm">The Project has no Epics yet.</p>
        ) : (
          <ul className="divide-y rounded-lg border bg-card text-sm">
            {epics.map((epic) => (
              <li key={epic.key} className="flex gap-3 px-3 py-2 wrap-anywhere">
                <KeyLink itemKey={epic.key} open={actions.open} />
                <span className="min-w-0">{epic.title}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
