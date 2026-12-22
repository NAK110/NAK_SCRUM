import { useQuery } from "@tanstack/react-query";
import type { BurndownDay, Sprint } from "@nak/shared";
import { useState } from "react";
import { burndownQuery } from "@/lib/api";

const height = 200;
const margin = { top: 16, right: 24, bottom: 24, left: 32 };

// * Gridlines fall on 1, 2, or 5 times a power of ten, at most about four of them.
function tickStep(max: number) {
  const rough = Math.max(1, max / 4);
  const unit = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((factor) => factor * unit).find((step) => step >= rough)!;
}

const idealText = (day: BurndownDay) => (day.idealFrom === undefined ? day.ideal : `${day.idealFrom} to ${day.ideal}`);

function Plot({ days, label }: { days: BurndownDay[]; label: string }) {
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);

  const highest = Math.max(1, ...days.flatMap((day) => [day.remaining ?? 0, day.ideal ?? 0, day.idealFrom ?? 0]));
  const step = tickStep(highest);
  const top = Math.ceil(highest / step) * step;
  const inner = Math.max(0, width - margin.left - margin.right);
  const x = (index: number) => margin.left + (days.length === 1 ? inner / 2 : (inner * index) / (days.length - 1));
  const y = (points: number) => margin.top + (height - margin.top - margin.bottom) * (1 - points / top);
  const line = (values: (day: BurndownDay) => (number | null | undefined)[]) =>
    days
      .flatMap((day, index) => values(day).flatMap((value) => (value == null ? [] : [`${x(index)},${y(value)}`])))
      .join(" ");
  const lastMeasured = days.findLastIndex((day) => day.remaining !== null);
  const shown = hovered === null ? null : days[hovered];

  return (
    <div
      ref={(element) => {
        if (!element) return;
        const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
        observer.observe(element);
        return () => observer.disconnect();
      }}
    >
      <svg
        role="img"
        aria-label={label}
        width="100%"
        height={height}
        className="block text-xs"
        onPointerMove={(event) => {
          const offset = event.clientX - event.currentTarget.getBoundingClientRect().left - margin.left;
          const index = Math.round((offset / (inner || 1)) * (days.length - 1));
          setHovered(Math.min(days.length - 1, Math.max(0, index)));
        }}
        onPointerLeave={() => setHovered(null)}
      >
        {Array.from({ length: top / step + 1 }, (_, index) => index * step).map((points) => (
          <g key={points}>
            <line x1={margin.left} x2={margin.left + inner} y1={y(points)} y2={y(points)} className="stroke-border" />
            <text x={margin.left - 6} y={y(points)} textAnchor="end" dominantBaseline="middle" className="fill-muted-foreground">
              {points}
            </text>
          </g>
        ))}
        <text x={margin.left} y={height - 6} className="fill-muted-foreground">
          {days[0]!.date.slice(5)}
        </text>
        <text x={margin.left + inner} y={height - 6} textAnchor="end" className="fill-muted-foreground">
          {days.at(-1)!.date.slice(5)}
        </text>
        {hovered !== null && <line x1={x(hovered)} x2={x(hovered)} y1={margin.top} y2={height - margin.bottom} className="stroke-muted-foreground" />}
        <polyline points={line((day) => [day.idealFrom, day.ideal])} fill="none" strokeWidth={2} strokeDasharray="6 4" className="stroke-muted-foreground" />
        <polyline points={line((day) => [day.remaining])} fill="none" strokeWidth={2} className="stroke-primary" />
        {days.map((day, index) =>
          day.remaining === null ? null : <circle key={day.date} cx={x(index)} cy={y(day.remaining)} r={4} strokeWidth={2} className="fill-primary stroke-card" />,
        )}
        {lastMeasured >= 0 && (
          <text x={x(lastMeasured)} y={y(days[lastMeasured]!.remaining!) - 10} textAnchor="middle" className="fill-foreground font-medium">
            {days[lastMeasured]!.remaining}
          </text>
        )}
      </svg>
      <p className="min-h-5 text-muted-foreground">
        {shown && `${shown.date}: remaining ${shown.remaining ?? "not measured"}, ideal ${idealText(shown) ?? "none"}`}
      </p>
    </div>
  );
}

function LegendItem({ label, dashed }: { label: string; dashed?: boolean }) {
  return (
    <li className="flex items-center gap-1.5">
      <svg aria-hidden="true" width={24} height={8}>
        <line x1={0} x2={24} y1={4} y2={4} strokeWidth={2} strokeDasharray={dashed ? "6 4" : undefined} className={dashed ? "stroke-muted-foreground" : "stroke-primary"} />
      </svg>
      {label}
    </li>
  );
}

export function BurndownChart({ sprint }: { sprint: Sprint }) {
  const { data, isError } = useQuery(burndownQuery(sprint.projectId, sprint.id));
  if (isError) return <p role="alert">The Burndown could not be loaded.</p>;
  if (!data) return null;

  return (
    <div className="space-y-2 rounded-md border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-medium">Burndown</h4>
        <ul className="flex flex-wrap gap-3 text-muted-foreground">
          <LegendItem label="Remaining Story Points" />
          <LegendItem label="Ideal" dashed />
        </ul>
      </div>
      <Plot days={data.days} label={`Burndown chart of ${sprint.name}`} />
      <details>
        <summary className="cursor-pointer underline">Burndown values</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <caption className="sr-only">Burndown of {sprint.name}</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="py-1 font-medium">Day</th>
              <th scope="col" className="py-1 font-medium">Remaining</th>
              <th scope="col" className="py-1 font-medium">Ideal</th>
            </tr>
          </thead>
          <tbody>
            {data.days.map((day) => (
              <tr key={day.date} className="border-b last:border-0">
                <th scope="row" className="py-1 pr-2 font-normal whitespace-nowrap">{day.date}</th>
                <td>{day.remaining}</td>
                <td>{idealText(day)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
