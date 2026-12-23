import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { BoardCard } from "@nak/shared";
import { TypeIcon } from "@/components/TypeIcon";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { awaitingAcceptanceQuery, myWorkQuery } from "@/lib/api";
import { isDueSoon, shortDate } from "@/lib/phnom-penh-time";
import { failureMessage } from "@/lib/refusal-messages";
import { OverdueMark } from "@/pages/WorkMarks";

type Entry = { key: string; type: BoardCard["type"]; title: string; overdue: boolean; blocked: boolean; toAccept: boolean; dueSoon: boolean; note: string };

// * The first mark that fits decides the place in the list.
const rank = (entry: Entry) => [entry.overdue, entry.blocked, entry.toAccept, entry.dueSoon].indexOf(true);

export function NeedsYou() {
  const myWork = useQuery({ ...myWorkQuery, retry: false });
  const waiting = useQuery({ ...awaitingAcceptanceQuery, retry: false });
  const loadError = myWork.error ?? waiting.error;

  if (loadError) return <p role="alert">{failureMessage(loadError, "What needs you could not be loaded.")}</p>;
  if (!myWork.data || !waiting.data) return null;

  // * Keyed by the Work Item key, so an item that is both assigned to the person and waiting for them appears once.
  const entries = new Map<string, Entry>();
  for (const { key, type, title, overdue, blockedReason, dueDate } of myWork.data.items) {
    const blocked = blockedReason !== null;
    const dueSoon = dueDate !== null && isDueSoon(dueDate);
    if (!overdue && !blocked && !dueSoon) continue;
    const note = blocked ? `Reason: ${blockedReason}` : `Due ${shortDate(dueDate!)}`;
    entries.set(key, { key, type, title, overdue, blocked, toAccept: false, dueSoon, note });
  }
  for (const { key, type, title, assignee } of waiting.data.items) {
    const mine = entries.get(key);
    if (mine) mine.toAccept = true;
    else entries.set(key, { key, type, title, overdue: false, blocked: false, toAccept: true, dueSoon: false, note: assignee?.name ?? "Not assigned" });
  }
  if (entries.size === 0) return null;

  return (
    <section aria-labelledby="needs-you" className="space-y-2">
      <h2 id="needs-you" className="font-semibold">
        Needs you
      </h2>
      <Card size="sm" className="py-0 data-[size=sm]:py-0">
        <ul className="divide-y">
          {[...entries.values()]
            .sort((a, b) => rank(a) - rank(b))
            .map((entry) => (
              <li key={entry.key}>
                <Link to="/work-items/$key" params={{ key: entry.key }} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-muted">
                  <span className="flex min-w-20 flex-wrap gap-1">
                    {entry.overdue && <OverdueMark />}
                    {entry.blocked && <Badge variant="destructive">Blocked</Badge>}
                    {entry.toAccept && <Badge variant="secondary">To accept</Badge>}
                    {rank(entry) === 3 && <Badge variant="secondary">Due soon</Badge>}
                  </span>
                  <TypeIcon type={entry.type} />
                  <span className="text-muted-foreground tabular-nums">{entry.key}</span>
                  <span className="min-w-40 flex-1 wrap-anywhere">{entry.title}</span>
                  <span className="min-w-0 text-muted-foreground wrap-anywhere">{entry.note}</span>
                </Link>
              </li>
            ))}
        </ul>
      </Card>
    </section>
  );
}
