import { Badge } from "@/components/ui/badge";

// * The words carry the meaning. The colour only adds to them, so the marks still read without colour.
export function BlockedMark({ reason }: { reason: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge variant="destructive">Blocked</Badge>
      <span className="min-w-0 wrap-anywhere">Reason: {reason}</span>
    </span>
  );
}

export function OverdueMark() {
  return <Badge variant="destructive">Overdue</Badge>;
}
