import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export const AcceptedProgress = ({ accepted, total, className }: { accepted: number; total: number; className?: string }) => (
  <Progress
    aria-label="Accepted points"
    value={accepted}
    max={total || 1}
    className={cn("**:data-[slot=progress-indicator]:bg-emerald-500 **:data-[slot=progress-track]:h-1.5", className)}
  />
);
