import { AtSign, Check, Clock, OctagonAlert, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Header, Shell, mount } from "../shell";

const start = [
  { id: 1, day: "Today", icon: OctagonAlert, text: "Ly Rithy marked NAK-38 as Blocked.", title: "Pick a visit time", time: "09:12", unread: true },
  { id: 2, day: "Today", icon: Clock, text: "NAK-41 is overdue.", title: "Send the booking confirmation by SMS", time: "08:00", unread: true },
  { id: 3, day: "Earlier", icon: AtSign, text: "Chan Vanna mentioned you in a comment on NAK-44.", title: "The date picker shows last year", time: "22 Dec, 16:40", unread: false },
  { id: 4, day: "Earlier", icon: UserPlus, text: "Sok Dara assigned NAK-46 to you.", title: "Cancel a visit from the confirmation message", time: "21 Dec, 10:05", unread: false },
  { id: 5, day: "Earlier", icon: Check, text: "Chan Vanna accepted NAK-30.", title: "Show the branch address", time: "19 Dec, 14:22", unread: false },
];

function Page() {
  const [list, setList] = useState(start);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const unread = list.filter((each) => each.unread).length;
  const shown = list.filter((each) => !onlyUnread || each.unread);

  return (
    <Shell active="Notifications">
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <Header title="Notifications">
          {[false, true].map((value) => (
            <Button key={String(value)} variant="outline" aria-pressed={onlyUnread === value} onClick={() => setOnlyUnread(value)} className="bg-card aria-pressed:border-primary aria-pressed:text-primary">
              {value ? `Unread ${unread}` : "All"}
            </Button>
          ))}
          <Button variant="ghost" disabled={unread === 0} onClick={() => setList(list.map((each) => ({ ...each, unread: false })))}>
            Mark all as read
          </Button>
        </Header>
        {shown.length === 0 && <p>You have no unread notifications.</p>}
        {["Today", "Earlier"].map((day) => {
          const here = shown.filter((each) => each.day === day);
          if (!here.length) return null;
          return (
            <section key={day} className="space-y-2">
              <h2 className="font-semibold">{day}</h2>
              <Card className="gap-0 py-0">
                <ul className="divide-y">
                  {here.map((each) => (
                    <li key={each.id} className={cn("flex items-center gap-3 px-4 py-3", each.unread && "bg-primary/5")}>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
                        <each.icon className="size-4" />
                      </span>
                      <a href="#" className="min-w-0 flex-1 wrap-anywhere hover:underline">
                        <span className={cn("block", each.unread && "font-medium")}>{each.text}</span>
                        <span className="block text-xs text-muted-foreground">
                          {each.title} · {each.time}
                        </span>
                      </a>
                      {each.unread && (
                        <Button variant="ghost" size="icon" title="Mark as read" aria-label="Mark as read" onClick={() => setList(list.map((other) => (other.id === each.id ? { ...other, unread: false } : other)))}>
                          <span className="size-2 rounded-full bg-primary" />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          );
        })}
      </div>
    </Shell>
  );
}

mount(<Page />);
