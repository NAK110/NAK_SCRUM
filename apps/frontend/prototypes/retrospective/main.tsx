import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Header, Shell, mount } from "../shell";

const columns = [
  { title: "What went well", bar: "bg-emerald-500", entries: [["Kim Sophea", "Pairing on the calendar finished it two days early."], ["Sok Dara", "Every Story was Ready before planning."]] },
  { title: "What didn't", bar: "bg-amber-500", entries: [["Ly Rithy", "We waited four days for the opening hours."]] },
  { title: "Actions", bar: "bg-blue-500", entries: [] },
];

mount(
  <Shell active="Retrospective">
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <Header crumb="NAK NAK Website" title="Retrospective">
        <Select aria-label="Sprint">
          <option>Sprint 7 (Active)</option>
          <option>Sprint 6 (Closed)</option>
        </Select>
      </Header>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {columns.map((column) => (
          <section key={column.title} className="space-y-2 rounded-xl bg-muted p-3">
            <h2 className="flex items-center gap-2 font-semibold">
              <span className={cn("size-2 rounded-full", column.bar)} />
              {column.title}
            </h2>
            {column.entries.map(([who, text]) => (
              <Card key={text} size="sm" className="gap-2 px-3">
                <p className="wrap-anywhere">{text}</p>
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Avatar name={who!} />
                  {who} · 22 Dec
                  <Button variant="ghost" size="xs" className="ml-auto">Edit</Button>
                  <Button variant="ghost" size="xs">Delete</Button>
                </p>
              </Card>
            ))}
            {!column.entries.length && <p className="text-muted-foreground">No entries yet.</p>}
            <Textarea aria-label={`New entry under ${column.title}`} placeholder="Add an entry" className="bg-card" />
            <Button variant="outline" className="bg-card">Add entry</Button>
          </section>
        ))}
      </div>
    </div>
  </Shell>,
);
