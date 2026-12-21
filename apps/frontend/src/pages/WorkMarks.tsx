import { Badge } from "@/components/ui/badge";

// * The words carry the meaning. The colour and the heavy border only add to them, so the marks still read without colour.
const markClass = "border-2 border-current font-semibold";

export function BlockedMark({ reason }: { reason: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge variant="destructive" className={markClass}>
        Blocked
      </Badge>
      <span>Reason: {reason}</span>
    </span>
  );
}

export function OverdueMark() {
  return (
    <Badge variant="destructive" className={markClass}>
      Overdue
    </Badge>
  );
}
