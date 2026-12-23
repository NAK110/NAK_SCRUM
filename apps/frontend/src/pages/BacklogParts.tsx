import { useDndContext, useDraggable, useDroppable } from "@dnd-kit/core";
import { Link } from "@tanstack/react-router";
import type { Backlog, MissingPiece, Person, Sprint } from "@nak/shared";
import { Ellipsis } from "lucide-react";
import type { ComponentProps, MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { pointsLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

export type Row = {
  key: string;
  title: string;
  type: "story" | "bug";
  storyPoints: number | null;
  // * Set for Backlog items only. The API sends a Sprint item without its Epic or readiness.
  backlog: Pick<Backlog["items"][number], "epicKey" | "ready" | "missing"> | null;
  assignee: Pick<Person, "name"> | null;
};

export type Group = { sprint: Sprint | null; rows: Row[] };

export type BacklogActions = {
  isFiltered: boolean;
  epicTitles: Map<string, string>;
  projectId: number;
  open: (key: string) => void;
  menuFor: (row: Row, group: Group) => { label: string; run: () => void; disabled?: boolean }[];
  canDrag: (group: Group) => boolean;
};

const missingLabels: Record<MissingPiece, string> = {
  description: "a description",
  acceptance_criteria: "an acceptance criterion",
  steps_to_reproduce: "steps to reproduce",
  story_points: "Story Points",
};

export const missingText = (missing: MissingPiece[]) => `Needs ${missing.map((piece) => missingLabels[piece]).join(", ")}`;

export const groupTotal = (group: Group) => group.sprint?.totalStoryPoints ?? group.rows.reduce((sum, row) => sum + (row.storyPoints ?? 0), 0);

export function Points({ value }: { value: number | null }) {
  const label = value === null ? "Not estimated" : pointsLabel(value);
  return (
    <span title={label} className="inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-full bg-muted px-1.5 text-xs font-medium tabular-nums">
      {value === null ? <span aria-hidden="true">–</span> : value}
      <span className="sr-only">{value === null ? label : label.slice(String(value).length)}</span>
    </span>
  );
}

export function EpicTag({ title }: { title: string | undefined }) {
  if (!title) return null;
  return <span className="max-w-40 rounded-md bg-violet-50 px-1.5 py-0.5 text-xs font-medium wrap-anywhere text-violet-800 dark:bg-violet-950 dark:text-violet-200">{title}</span>;
}

export function KeyLink({ itemKey, open }: { itemKey: string; open: (key: string) => void }) {
  function onClick(event: MouseEvent) {
    // * A modified click still opens the full page in a new tab or window.
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    open(itemKey);
  }
  return (
    <Link to="/work-items/$key" params={{ key: itemKey }} onClick={onClick} className="shrink-0 text-muted-foreground tabular-nums hover:underline">
      {itemKey}
    </Link>
  );
}

export const openFromRow = (key: string, open: (key: string) => void) => (event: MouseEvent) => {
  // * React bubbles clicks out of the portalled menu to the row, so anything outside the row's own DOM is ignored.
  const target = event.target as HTMLElement;
  if (event.currentTarget.contains(target) && !target.closest("a, button")) open(key);
};

export function RowMenu({ row, group, actions }: { row: Row; group: Group; actions: BacklogActions }) {
  const items = actions.menuFor(row, group);
  if (items.length === 0) return <span className="w-6 shrink-0" />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Actions for ${row.key}`} render={<Button variant="ghost" size="icon-xs" className="text-muted-foreground" />}>
        <Ellipsis className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto max-w-72 min-w-44">
        {items.map((item) => (
          <DropdownMenuItem key={item.label} disabled={item.disabled} onClick={item.run} className="py-1.5 wrap-anywhere">
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// * A row and its drop target share one id, because dnd-kit keeps draggables and droppables apart.
export function DragRow({ row, group, index, actions, className, ...props }: ComponentProps<"li"> & { row: Row; group: Group; index: number; actions: BacklogActions }) {
  const id = `row:${row.key}`;
  const drag = useDraggable({ id, data: { row, group }, disabled: !actions.canDrag(group) });
  const drop = useDroppable({ id, data: { group, index } });
  return (
    <li
      {...props}
      {...drag.listeners}
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      onClick={openFromRow(row.key, actions.open)}
      className={cn("cursor-pointer select-none", drag.isDragging && "opacity-30", className)}
    />
  );
}

export function DropGroup({ group, className, ...props }: ComponentProps<"section"> & { group: Group }) {
  const { setNodeRef } = useDroppable({ id: `group:${group.sprint?.id ?? "backlog"}`, data: { group } });
  const { active, over } = useDndContext();
  const from = (active?.data.current as { group: Group } | undefined)?.group;
  const to = (over?.data.current as { group: Group } | undefined)?.group;
  const targeted = to !== undefined && from?.sprint?.id !== to.sprint?.id && to.sprint?.id === group.sprint?.id;
  return <section {...props} ref={setNodeRef} className={cn(className, targeted && "ring-2 ring-primary ring-inset")} />;
}
