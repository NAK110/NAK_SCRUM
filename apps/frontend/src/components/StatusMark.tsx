import type { WorkItemStatus } from "@nak/shared";
import { statusLabels } from "@/lib/labels";
import { statusTones } from "@/lib/status-tones";
import { cn } from "@/lib/utils";

export const StatusMark = ({ status, className }: { status: WorkItemStatus; className?: string }) => (
  <span className={cn("flex items-center gap-2", className)}>
    <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", statusTones[status].dot)} />
    {statusLabels[status]}
  </span>
);
