import { useDraggable } from "@dnd-kit/core";
import type { BoardCard, WorkItemStatus } from "@nak/shared";
import { Ellipsis, GripVertical } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { TypeIcon } from "@/components/TypeIcon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { statusLabels } from "@/lib/labels";
import { phnomPenhToday, shortDate } from "@/lib/phnom-penh-time";
import { cn } from "@/lib/utils";
import { KeyLink, openFromRow, Points } from "@/pages/BacklogParts";
import { BlockedMark, OverdueMark } from "@/pages/WorkMarks";

const entryClass = "gap-2.5 px-3 text-sm shadow-xs";

function Face({ card, open, controls }: { card: BoardCard; open: (key: string) => void; controls?: ReactNode }) {
  const overdue = card.dueDate !== null && card.dueDate < phnomPenhToday() && card.status !== "done";
  const assignee = card.assignee?.name ?? "Not assigned";
  return (
    <>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <TypeIcon type={card.type} />
        <KeyLink itemKey={card.key} open={open} />
        {card.storyKey && <span className="tabular-nums">in {card.storyKey}</span>}
        <span className="ml-auto" />
        {controls}
      </div>
      <p className="font-medium text-pretty wrap-anywhere">{card.title}</p>
      {card.blockedReason !== null && (
        <p className="text-xs">
          <BlockedMark reason={card.blockedReason} />
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span title={assignee}>
          <Avatar name={card.assignee?.name ?? null} />
          <span className="sr-only">{assignee}</span>
        </span>
        {card.dueDate && <span className={cn("tabular-nums", overdue && "font-medium text-destructive")}>Due {shortDate(card.dueDate)}</span>}
        {overdue && <OverdueMark />}
        {card.storyPoints !== null && (
          <span className="ml-auto">
            <Points value={card.storyPoints} />
          </span>
        )}
      </div>
    </>
  );
}

export function BoardEntry({ card, moves, canAccept, onMove, onOpen }: { card: BoardCard; moves: WorkItemStatus[]; canAccept: boolean; onMove: (status: WorkItemStatus) => void; onOpen: (key: string) => void }) {
  const movable = moves.length > 0;
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({ id: card.key, disabled: !movable });
  return (
    <li ref={setNodeRef} {...listeners} onClick={openFromRow(card.key, onOpen)} className={cn("group select-none", movable ? "cursor-grab" : "cursor-pointer", isDragging && "opacity-30")}>
      <Card size="sm" className={cn(entryClass, "group-hover:ring-primary/40")}>
        <Face
          card={card}
          open={onOpen}
          controls={
            <>
              {movable && (
                <Button ref={setActivatorNodeRef} {...attributes} variant="ghost" size="icon-xs" aria-label={`Drag ${card.key}`} className="-my-1 cursor-grab opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
                  <GripVertical className="size-4" />
                </Button>
              )}
              {(movable || canAccept) && (
                <DropdownMenu>
                  <DropdownMenuTrigger aria-label={`Actions for ${card.key}`} render={<Button variant="ghost" size="icon-xs" className="-my-1" />}>
                    <Ellipsis className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-auto min-w-44">
                    {canAccept && (
                      <DropdownMenuItem className="py-1.5" onClick={() => onOpen(card.key)}>
                        Review and accept
                      </DropdownMenuItem>
                    )}
                    {moves.map((status) => (
                      <DropdownMenuItem key={status} className="py-1.5" onClick={() => onMove(status)}>
                        Move to {statusLabels[status]}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </>
          }
        />
      </Card>
    </li>
  );
}

export function LiftedEntry({ card }: { card: BoardCard }) {
  return (
    <Card size="sm" className={cn(entryClass, "rotate-2 cursor-grabbing shadow-xl ring-primary/50")}>
      <Face card={card} open={() => {}} />
    </Card>
  );
}
