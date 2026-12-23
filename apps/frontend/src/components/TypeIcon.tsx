import type { BoardCard } from "@nak/shared";
import { Bookmark, Bug, SquareCheck, Zap } from "lucide-react";
import { workItemTypeLabels } from "@/lib/labels";
import { cn } from "@/lib/utils";

const icons = {
  story: [Bookmark, "text-emerald-600"],
  bug: [Bug, "text-red-600"],
  task: [SquareCheck, "text-blue-600"],
  epic: [Zap, "text-violet-600"],
} as const;

export function TypeIcon({ type }: { type: BoardCard["type"] | "epic" }) {
  const [Icon, tone] = icons[type];
  return <Icon role="img" aria-label={type === "epic" ? "Epic" : workItemTypeLabels[type]} className={cn("size-4 shrink-0", tone)} />;
}
