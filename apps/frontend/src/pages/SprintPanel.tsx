import type { Board, BoardCard } from "@nak/shared";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { daysBetween, phnomPenhToday, shortDate } from "@/lib/phnom-penh-time";

export function SprintPanel({ sprint, cards }: { sprint: NonNullable<Board["sprint"]>; cards: BoardCard[] }) {
  const estimated = cards.filter((card) => card.type !== "task");
  const points = (list: BoardCard[]) => list.reduce((sum, card) => sum + (card.storyPoints ?? 0), 0);
  const total = points(estimated);
  const accepted = points(estimated.filter((card) => card.status === "done"));
  // * Counts today, so the last day of the Sprint shows 1 day left.
  const daysLeft = daysBetween(phnomPenhToday(), sprint.endDate) + 1;

  return (
    <Card size="sm" className="flex-row flex-wrap items-center justify-between gap-x-8 px-4">
      <div className="min-w-0 space-y-1 wrap-anywhere">
        <p>
          <span className="font-semibold">{sprint.name}</span>
          <span className="text-muted-foreground">
            {" "}
            · {shortDate(sprint.startDate)} to {shortDate(sprint.endDate)}
          </span>
        </p>
        <p className="text-muted-foreground">{sprint.goal}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        {daysLeft > 0 ? (
          <p>
            <span className="block text-2xl font-semibold tabular-nums">{daysLeft}</span>
            <span className="text-muted-foreground">{daysLeft === 1 ? "day left" : "days left"}</span>
          </p>
        ) : (
          <p className="font-medium">The Sprint has ended</p>
        )}
        <div className="w-44">
          <p>
            <span className="text-2xl font-semibold tabular-nums">{accepted}</span>
            <span className="text-muted-foreground"> of {total} points accepted</span>
          </p>
          <Progress aria-label="Accepted points" value={accepted} max={total || 1} className="mt-1.5 **:data-[slot=progress-indicator]:bg-emerald-500 **:data-[slot=progress-track]:h-1.5" />
        </div>
      </div>
    </Card>
  );
}
