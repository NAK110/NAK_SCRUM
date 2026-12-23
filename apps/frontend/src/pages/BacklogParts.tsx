import { Menu } from "@base-ui/react/menu";
import { Link } from "@tanstack/react-router";
import type { Backlog, MissingPiece, Person, Sprint } from "@nak/shared";
import { Bookmark, Bug, Ellipsis } from "lucide-react";
import type { DragEvent, MouseEvent } from "react";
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
  dragProps: (row: Row, group: Group) => object;
  dropProps: (group: Group, beforeIndex?: number) => object;
};

const missingLabels: Record<MissingPiece, string> = {
  description: "a description",
  acceptance_criteria: "an acceptance criterion",
  steps_to_reproduce: "steps to reproduce",
  story_points: "Story Points",
};

export const missingText = (missing: MissingPiece[]) => `Needs ${missing.map((piece) => missingLabels[piece]).join(", ")}`;

export const groupTotal = (group: Group) => group.sprint?.totalStoryPoints ?? group.rows.reduce((sum, row) => sum + (row.storyPoints ?? 0), 0);

export function TypeIcon({ type }: { type: Row["type"] }) {
  const Icon = type === "bug" ? Bug : Bookmark;
  return <Icon role="img" aria-label={type === "bug" ? "Bug" : "Story"} className={cn("size-4 shrink-0", type === "bug" ? "text-red-600" : "text-primary")} />;
}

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
    <Menu.Root>
      <Menu.Trigger aria-label={`Actions for ${row.key}`} className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-transform duration-150 ease-out hover:bg-muted active:scale-[0.97]">
        <Ellipsis className="size-4" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-50">
          <Menu.Popup className="min-w-44 max-w-72 origin-(--transform-origin) rounded-lg bg-popover p-1 shadow-lg ring-1 ring-foreground/10 transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            {items.map((item) => (
              <Menu.Item key={item.label} disabled={item.disabled} onClick={item.run} className="cursor-default rounded-md px-2 py-1.5 text-sm wrap-anywhere outline-none data-disabled:opacity-40 data-highlighted:bg-muted">
                {item.label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function allowDrop(onDrop: () => void) {
  return {
    onDragOver: (event: DragEvent) => event.preventDefault(),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      onDrop();
    },
  };
}
