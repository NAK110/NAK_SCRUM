import type { WorkItemStatus } from "@nak/shared";

export const statusTones: Record<WorkItemStatus, { column: string; dot: string; title: string; target: string }> = {
  to_do: { column: "bg-slate-100", dot: "bg-slate-400", title: "text-slate-700", target: "bg-slate-200 ring-slate-500" },
  in_progress: { column: "bg-blue-50", dot: "bg-blue-500", title: "text-blue-800", target: "bg-blue-100 ring-blue-500" },
  in_review: { column: "bg-amber-50", dot: "bg-amber-500", title: "text-amber-800", target: "bg-amber-100 ring-amber-500" },
  done: { column: "bg-emerald-50", dot: "bg-emerald-500", title: "text-emerald-800", target: "bg-emerald-100 ring-emerald-500" },
};
