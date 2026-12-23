import { TypeIcon } from "@/components/TypeIcon";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { statusTones } from "@/lib/status-tones";
import { statusLabels } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Header, Shell, mount } from "../shell";

type Item = { type: "story" | "bug" | "task"; key: string; title: string; where: string; status: keyof typeof statusLabels; due: string; overdue?: boolean; blocked?: string };

const groups: [string, Item[]][] = [
  ["Overdue and Blocked", [
    { type: "task", key: "NAK-41", title: "Send the booking confirmation by SMS", where: "NAK Website · Sprint 7 · in NAK-38", status: "in_progress", due: "21 Dec", overdue: true },
    { type: "story", key: "NAK-38", title: "Pick a visit time", where: "NAK Website · Sprint 7", status: "in_progress", due: "26 Dec", blocked: "Waiting for the branch opening hours" },
  ]],
  ["Due soon", [{ type: "bug", key: "NAK-44", title: "The date picker shows last year", where: "NAK Website · Sprint 7", status: "to_do", due: "24 Dec" }]],
  ["Later", [
    { type: "story", key: "NAK-46", title: "Cancel a visit from the confirmation message", where: "NAK Website · Sprint 7", status: "to_do", due: "27 Dec" },
  ]],
  ["Done", [{ type: "task", key: "WHS-19", title: "Print shelf labels", where: "Warehouse Stock Counting · Sprint 2 · in WHS-12", status: "done", due: "22 Dec" }]],
];

mount(
  <Shell active="My Work">
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <Header title="My Work" />
      {groups.map(([name, items]) => (
        <section key={name} className="space-y-2">
          <h2 className="font-semibold">
            {name} <span className="font-normal text-muted-foreground">{items.length}</span>
          </h2>
          <Card className="gap-0 py-0">
            <ul className="divide-y">
              {items.map((item) => (
                <li key={item.key}>
                  <a href="#" className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-muted">
                    <TypeIcon type={item.type} />
                    <div className="min-w-48 flex-1 space-y-1 wrap-anywhere">
                      <p>
                        <span className="mr-2 text-muted-foreground tabular-nums">{item.key}</span>
                        <span className="font-medium">{item.title}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">{item.where}</p>
                      {item.blocked && (
                        <p className="text-xs">
                          <Badge variant="destructive">Blocked</Badge> {item.blocked}
                        </p>
                      )}
                    </div>
                    <span className="flex w-28 items-center gap-2">
                      <span className={cn("size-2 rounded-full", statusTones[item.status].dot)} />
                      {statusLabels[item.status]}
                    </span>
                    <span className="w-16 text-right tabular-nums">{item.overdue ? <Badge variant="destructive">{item.due}</Badge> : item.due}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  </Shell>,
);
