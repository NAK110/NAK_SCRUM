import type { Board, BoardCard } from "@nak/shared";
import { Card } from "@/components/ui/card";
import { dateRange } from "@/lib/phnom-penh-time";
import { daysLeft, pointsProgress } from "@/lib/sprint-progress";
import { AcceptedProgress } from "@/components/AcceptedProgress";

export function SprintPanel({ sprint, cards }: { sprint: NonNullable<Board["sprint"]>; cards: BoardCard[] }) {
  const { accepted, total } = pointsProgress(cards);
  const left = daysLeft(sprint.endDate);

  return (
    <Card size="sm" className="flex-row flex-wrap items-center justify-between gap-x-8 px-4">
      <div className="min-w-0 space-y-1 wrap-anywhere">
        <p>
          <span className="font-semibold">{sprint.name}</span>
          <span className="text-muted-foreground">
            {" "}
            · {dateRange(sprint.startDate, sprint.endDate)}
          </span>
        </p>
        <p className="text-muted-foreground">{sprint.goal}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        {left > 0 ? (
          <p>
            <span className="block text-2xl font-semibold tabular-nums">{left}</span>
            <span className="text-muted-foreground">{left === 1 ? "day left" : "days left"}</span>
          </p>
        ) : (
          <p className="font-medium">The Sprint has ended</p>
        )}
        <div className="w-44">
          <p>
            <span className="text-2xl font-semibold tabular-nums">{accepted}</span>
            <span className="text-muted-foreground"> of {total} points accepted</span>
          </p>
          <AcceptedProgress accepted={accepted} total={total} className="mt-1.5" />
        </div>
      </div>
    </Card>
  );
}
