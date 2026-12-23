import { ChevronRight, Plus } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { TypeIcon } from "@/components/TypeIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { statusLabels } from "@/lib/labels";
import { statusTones } from "@/lib/status-tones";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { Header, Shell, mount } from "../shell";

const items = [
  { type: "story", key: "NAK-30", title: "Show the branch address", status: "done", points: 8, who: "Kim Sophea", when: "14 to 17 Dec" },
  { type: "story", key: "NAK-38", title: "Pick a visit time", status: "in_progress", points: 8, who: "Ly Rithy", when: "17 to 26 Dec" },
  { type: "bug", key: "NAK-44", title: "The date picker shows last year", status: "to_do", points: 3, who: "Heng Bopha", when: "22 to 24 Dec" },
  { type: "story", key: "NAK-46", title: "Cancel a visit from the confirmation message", status: "in_review", points: 5, who: "Kim Sophea", when: "21 to 27 Dec" },
] as const;

type Row = { type: "story" | "bug"; key: string; title: string; status: keyof typeof statusLabels; points: number; who: string; when: string };

function Rows({ list, action }: { list: readonly Row[]; action?: string }) {
  return (
    <ul className="divide-y border-t">
      {list.map((item) => (
        <li key={item.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <TypeIcon type={item.type} />
          <span className="min-w-48 flex-1 wrap-anywhere">
            <span className="mr-2 text-muted-foreground">{item.key}</span>
            {item.title}
          </span>
          <span className="flex w-24 items-center gap-2">
            <span className={cn("size-2 rounded-full", statusTones[item.status].dot)} />
            {statusLabels[item.status]}
          </span>
          <Badge variant="secondary">{item.points}</Badge>
          <span title={item.who}>
            <Avatar name={item.who} />
          </span>
          <span className="w-24 text-muted-foreground">{item.when}</span>
          {action && (
            <Button variant="ghost" size="xs">
              {action}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Panel({ trigger, title, submit, children }: { trigger: ReactNode; title: string; submit: string; children: ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger render={trigger as React.ReactElement} />
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <form className="flex flex-col gap-4 px-4 pb-4" onSubmit={(event) => event.preventDefault()}>
          {children}
          <Button type="submit" size="lg">
            {submit}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="flex flex-col gap-1">
    <span className="font-medium">{label}</span>
    {children}
  </label>
);

const sprintFields = (
  <>
    <Field label="Sprint name">
      <Input />
    </Field>
    <Field label="Sprint goal">
      <Textarea />
    </Field>
    <Field label="Start date">
      <Input type="date" />
    </Field>
  </>
);

// * Values left from 29 Story Points on each day of Sprint 7. Null is a day that has not come.
const remaining = [29, 29, 29, 21, 21, 21, 21, 16, 16, 16, null, null, null, null];

function Burndown() {
  const x = (index: number) => 30 + (index * 560) / 13;
  const y = (points: number) => 10 + (1 - points / 29) * 130;
  return (
    <svg viewBox="0 0 600 165" className="w-full text-[11px]" role="img" aria-label="Burndown chart of Sprint 7">
      {[0, 10, 20].map((points) => (
        <g key={points}>
          <line x1={30} x2={590} y1={y(points)} y2={y(points)} className="stroke-border" />
          <text x={22} y={y(points) + 4} textAnchor="end" className="fill-muted-foreground">
            {points}
          </text>
        </g>
      ))}
      <line x1={x(0)} y1={y(29)} x2={x(13)} y2={y(0)} strokeDasharray="6 4" strokeWidth={2} className="stroke-muted-foreground" />
      <polyline fill="none" strokeWidth={2} className="stroke-primary" points={remaining.flatMap((value, index) => (value === null ? [] : [`${x(index)},${y(value)}`])).join(" ")} />
      <text x={x(0)} y={160} className="fill-muted-foreground">14 Dec</text>
      <text x={x(13)} y={160} textAnchor="end" className="fill-muted-foreground">27 Dec</text>
    </svg>
  );
}

mount(
  <Shell active="Sprints">
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <Header crumb="NAK NAK Website" title="Sprints">
        <Panel title="New Sprint" submit="Create Sprint" trigger={<Button size="lg"><Plus />New Sprint</Button>}>
          {sprintFields}
        </Panel>
      </Header>

      <Card className="flex-row flex-wrap items-center gap-3 bg-amber-50 px-4 ring-amber-300">
        <span className="flex-1 wrap-anywhere">
          <span className="font-medium">NAK-35 has no active Assignee.</span> Meas Piseth left the Project.
        </span>
        <Select aria-label="Reassign NAK-35">
          <option>Reassign to</option>
        </Select>
      </Card>

      <Card className="gap-4 pb-0">
        <div className="flex flex-wrap items-start gap-4 px-4">
          <div className="min-w-48 flex-1">
            <p>
              <span className="text-base font-semibold">Sprint 7</span> <Badge>Active</Badge>
              <span className="ml-2 text-muted-foreground">14 Dec to 27 Dec · 5 days left</span>
            </p>
            <p className="text-muted-foreground">Customers can book a visit online without phoning us.</p>
          </div>
          <Panel title="Add a Ready item to Sprint 7" submit="Add to Sprint 7" trigger={<Button variant="outline">Add item</Button>}>
            <Field label="Item to add"><Select><option>Choose a Ready item</option></Select></Field>
            <Field label="Assignee"><Select><option>Choose a Team Member</option></Select></Field>
            <Field label="Start date"><Input type="date" /></Field>
            <Field label="Due date"><Input type="date" /></Field>
          </Panel>
          <Panel title="Close Sprint 7" submit="Close Sprint 7" trigger={<Button variant="outline">Close Sprint</Button>}>
            <p>Choose where each unfinished item goes. Items sent to the Backlog go to the top.</p>
            {items.filter((item) => item.status !== "done").map((item) => (
              <Field key={item.key} label={`${item.key} ${item.title}`}>
                <Select><option>Choose a destination</option><option>Top of the Backlog</option><option>Sprint 8</option></Select>
              </Field>
            ))}
          </Panel>
        </div>
        <div className="grid gap-4 px-4 lg:grid-cols-[14rem_1fr]">
          <div>
            <p><span className="text-3xl font-semibold tabular-nums">13</span> <span className="text-muted-foreground">of 29 points accepted</span></p>
            <Progress aria-label="Accepted points" value={13} max={29} className="mt-2 **:data-[slot=progress-indicator]:bg-emerald-500 **:data-[slot=progress-track]:h-1.5" />
          </div>
          <div>
            <p className="font-medium">Burndown <span className="ml-2 text-xs font-normal text-muted-foreground">Solid: remaining. Dashed: ideal.</span></p>
            <Burndown />
          </div>
        </div>
        <Rows list={items} action="Take out" />
      </Card>

      <Card className="gap-3 pb-0">
        <div className="flex flex-wrap items-center gap-3 px-4">
          <div className="min-w-48 flex-1">
            <p>
              <span className="text-base font-semibold">Sprint 8</span> <Badge variant="outline">Planned</Badge>
              <span className="ml-2 text-muted-foreground">28 Dec to 10 Jan 2027 · 8 points</span>
            </p>
            <p className="text-muted-foreground">Send a reminder the day before a visit.</p>
          </div>
          <Panel title="Edit Sprint 8" submit="Save Sprint" trigger={<Button variant="outline">Edit</Button>}>
            {sprintFields}
          </Panel>
          <Button>Start Sprint</Button>
        </div>
        <Rows list={[{ ...items[1], key: "NAK-51", title: "Send a reminder the day before", status: "to_do", when: "Not set" }]} action="Take out" />
      </Card>

      <details className="group rounded-xl bg-card ring-1 ring-foreground/10">
        <summary className="flex cursor-pointer flex-wrap items-center gap-2 p-4">
          <ChevronRight className="size-4 group-open:rotate-90" />
          <span className="font-semibold">Sprint 6</span> <Badge variant="secondary">Closed</Badge>
          <span className="text-muted-foreground">30 Nov to 13 Dec · 21 points accepted</span>
        </summary>
        <Rows list={[items[0]]} />
      </details>
    </div>
  </Shell>,
);
