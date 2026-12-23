import { Pencil } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { TypeIcon } from "@/components/TypeIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Header, Shell, mount } from "../shell";

const Property = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[6rem_1fr] items-center gap-2">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 wrap-anywhere">{children}</dd>
  </div>
);

function Page() {
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"Comments" | "History">("Comments");

  return (
    <Shell active="Projects">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-muted-foreground">
            <TypeIcon type="story" /> NAK NAK Website / NAK-20 Online booking / <span className="text-foreground">NAK-38</span>
          </p>
          <Header title="Pick a visit time">
            <Button variant="outline" onClick={() => setEditing(!editing)}>
              <Pencil />
              Edit
            </Button>
            <Button variant="ghost">Archive Story</Button>
          </Header>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-6">
            <Card className="px-4">
              {editing ? (
                <form className="space-y-3" onSubmit={(event) => event.preventDefault()}>
                  <Input aria-label="Title" defaultValue="Pick a visit time" />
                  <Textarea aria-label="Description" defaultValue="As a customer I want to pick a time so that nobody has to phone me." />
                  <Textarea aria-label="Acceptance criteria" defaultValue={"Only open hours are offered.\nA full slot can't be picked."} />
                  <div className="flex gap-2">
                    <Button>Save changes</Button>
                    <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
                  </div>
                </form>
              ) : (
                <>
                  <h2 className="font-semibold">Description</h2>
                  <p>As a customer I want to pick a time so that nobody has to phone me.</p>
                  <h2 className="font-semibold">Acceptance criteria</h2>
                  <ul className="list-disc pl-5">
                    <li>Only open hours are offered.</li>
                    <li>A full slot can't be picked.</li>
                  </ul>
                </>
              )}
            </Card>

            <section className="space-y-2">
              <h2 className="font-semibold">Tasks <span className="font-normal text-muted-foreground">1 of 2 done</span></h2>
              <Card className="gap-0 py-0">
                <ul className="divide-y">
                  {[["NAK-40", "Show free slots for a day", "Kim Sophea", "Done"], ["NAK-41", "Send the booking confirmation by SMS", "Ly Rithy", "In Progress"]].map(([key, title, who, status]) => (
                    <li key={key} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                      <TypeIcon type="task" />
                      <span className="min-w-40 flex-1 wrap-anywhere">
                        <span className="mr-2 text-muted-foreground">{key}</span>
                        {title}
                      </span>
                      <Avatar name={who!} />
                      <Badge variant="secondary">{status}</Badge>
                    </li>
                  ))}
                </ul>
                <form className="flex gap-2 border-t bg-muted/50 p-3" onSubmit={(event) => event.preventDefault()}>
                  <Input aria-label="Task title" placeholder="Add a Task" className="bg-card" />
                  <Button type="submit" variant="outline">Add Task</Button>
                </form>
              </Card>
            </section>

            <section className="space-y-3">
              <div className="flex gap-1 border-b">
                {(["Comments", "History"] as const).map((name) => (
                  <Button key={name} variant="ghost" aria-pressed={tab === name} onClick={() => setTab(name)} className="rounded-none border-b-2 border-b-transparent aria-pressed:border-b-primary aria-pressed:text-primary">
                    {name}
                  </Button>
                ))}
              </div>
              {tab === "Comments" ? (
                <>
                  <div className="flex gap-3">
                    <Avatar name="Chan Vanna" className="size-8 text-xs" />
                    <p>
                      <span className="font-medium">Chan Vanna</span> <span className="text-muted-foreground">22 Dec, 16:40</span>
                      <span className="block">Lunch hour is closed on Fridays too.</span>
                    </p>
                  </div>
                  <Textarea aria-label="New comment" placeholder="Write a comment. Type @ to mention someone." className="bg-card" />
                  <Button>Add comment</Button>
                </>
              ) : (
                <ol className="space-y-3 border-l pl-4">
                  <li><span className="font-medium">Ly Rithy</span> marked it as Blocked: Waiting for the branch opening hours. <span className="text-muted-foreground">23 Dec, 09:12</span></li>
                  <li><span className="font-medium">Sok Dara</span> changed the Status from To Do to In Progress. <span className="text-muted-foreground">17 Dec, 10:00</span></li>
                </ol>
              )}
            </section>
          </div>

          <aside aria-label="Details" className="space-y-4">
            <Card className="bg-red-50 px-4 ring-red-200">
              <p><Badge variant="destructive">Blocked</Badge> Waiting for the branch opening hours</p>
              <Button variant="outline" size="sm" className="self-start bg-card">Remove Blocked mark</Button>
            </Card>
            <Card className="px-4">
              <dl className="space-y-3">
                <Property label="Status">In Progress</Property>
                <Property label="Assignee">
                  <Select aria-label="Assignee" className="w-full"><option>Ly Rithy</option></Select>
                </Property>
                <Property label="Timeline">
                  <span className="flex flex-col gap-1">
                    <Input type="date" aria-label="Start date" defaultValue="2026-12-17" />
                    <Input type="date" aria-label="Due date" defaultValue="2026-12-26" />
                  </span>
                </Property>
                <Property label="Sprint">Sprint 7</Property>
                <Property label="Story Points">
                  <Select aria-label="Story Points"><option>8</option></Select>
                </Property>
                <Property label="Readiness"><Badge>Ready</Badge></Property>
              </dl>
            </Card>
          </aside>
        </div>
      </div>
    </Shell>
  );
}

mount(<Page />);
