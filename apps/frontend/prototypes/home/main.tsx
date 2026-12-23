// ! Throwaway preview of the Home page with sample data. Delete it once the real page is built.
import { Bell, CircleCheck, FolderKanban, IterationCw, Kanban, ListOrdered, Plus, Search, User, Users } from "lucide-react";
import { StrictMode, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Avatar } from "@/components/Avatar";
import { TypeIcon } from "@/components/TypeIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import "@/index.css";

const projects = [
  {
    key: "NAK",
    name: "NAK Website",
    role: "Scrum Master",
    members: ["Sok Dara", "Chan Vanna", "Kim Sophea", "Ly Rithy", "Heng Bopha"],
    sprint: { name: "Sprint 7", goal: "Customers can book a visit online without phoning us.", range: "14 Dec to 27 Dec", daysLeft: 5, accepted: 13, total: 29 },
  },
  {
    key: "WHS",
    name: "Warehouse Stock Counting and Supplier Returns",
    role: "Product Owner",
    members: ["Chan Vanna", "Meas Piseth", "Ouk Sreyneang"],
    sprint: { name: "Sprint 2", goal: "Count one aisle with a phone and see the difference from the books.", range: "9 Dec to 22 Dec", daysLeft: 0, accepted: 18, total: 21 },
  },
  { key: "HR", name: "Leave Requests", role: "Team Member", members: ["Sok Dara", "Heng Bopha"], sprint: null },
];

type Flag = "Overdue" | "Blocked" | "To accept" | "Due soon";
const attention: { flag: Flag; type: "story" | "bug" | "task"; key: string; title: string; note: string }[] = [
  { flag: "Overdue", type: "task", key: "NAK-41", title: "Send the booking confirmation by SMS", note: "Due 21 Dec" },
  { flag: "Blocked", type: "story", key: "NAK-38", title: "Pick a visit time", note: "Waiting for the branch opening hours" },
  { flag: "To accept", type: "story", key: "WHS-12", title: "Scan a shelf label and enter the count", note: "Meas Piseth" },
  { flag: "Due soon", type: "bug", key: "NAK-44", title: "The date picker shows last year", note: "Due 24 Dec" },
];

function ProjectCard({ project }: { project: (typeof projects)[number] }) {
  const { sprint } = project;
  return (
    <Card className="gap-4 px-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
          {project.key}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold wrap-anywhere">
            <a href="#" className="hover:underline">
              {project.name}
            </a>
          </h2>
          <p className="text-muted-foreground">You are {project.role}</p>
        </div>
      </div>

      {sprint ? (
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p>
              <span className="font-medium">{sprint.name}</span>
              <span className="text-muted-foreground"> · {sprint.range}</span>
            </p>
            {sprint.daysLeft > 0 ? <p className="text-muted-foreground">{sprint.daysLeft} days left</p> : <Badge variant="destructive">Sprint has ended</Badge>}
          </div>
          <p className="flex-1 text-muted-foreground wrap-anywhere">{sprint.goal}</p>
          <Progress aria-label="Accepted points" value={sprint.accepted} max={sprint.total} className="**:data-[slot=progress-indicator]:bg-emerald-500 **:data-[slot=progress-track]:h-1.5" />
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">{sprint.accepted}</span> of {sprint.total} points accepted
          </p>
        </div>
      ) : (
        <p className="flex-1 rounded-lg border border-dashed p-3 text-muted-foreground">No active Sprint.</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <div className="flex -space-x-1.5" aria-label={`${project.members.length} members`}>
          {project.members.map((name) => (
            <Avatar key={name} name={name} className="size-7 ring-2 ring-card" />
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {[
            ["Board", Kanban],
            ["Backlog", ListOrdered],
            ["Sprints", IterationCw],
          ].map(([label, Icon]) => {
            const Mark = Icon as typeof Kanban;
            return (
              <Button key={label as string} variant="ghost" size="sm">
                <Mark />
                {label as string}
              </Button>
            );
          })}
        </div>
      </div>
    </Card>
  );
}

function Attention() {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">Needs you</h2>
      <Card size="sm" className="gap-0 py-0 data-[size=sm]:py-0">
        <ul className="divide-y">
          {attention.map((item) => (
            <li key={item.key}>
              <a href="#" className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-muted">
                <Badge variant={item.flag === "Overdue" || item.flag === "Blocked" ? "destructive" : "secondary"} className="w-20">
                  {item.flag}
                </Badge>
                <TypeIcon type={item.type} />
                <span className="text-muted-foreground tabular-nums">{item.key}</span>
                <span className="min-w-40 flex-1 wrap-anywhere">{item.title}</span>
                <span className="text-muted-foreground wrap-anywhere">{item.note}</span>
              </a>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function NewProject() {
  return (
    <Sheet>
      <SheetTrigger render={<Button size="lg" />}>
        <Plus />
        New Project
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>New Project</SheetTitle>
        </SheetHeader>
        <form className="flex flex-col gap-4 px-4 pb-4" onSubmit={(event) => event.preventDefault()}>
          <Field label="Project name">
            <Input />
          </Field>
          <Field label="Project key" hint="2 to 10 capital letters or digits, such as NAK. It starts every item number.">
            <Input />
          </Field>
          <Field label="Sprint length (days)" hint="Between 1 and 28. Two weeks is 14.">
            <Input type="number" defaultValue={14} />
          </Field>
          <Field label="Product Owner" hint="Decides what the Project needs.">
            <Select>
              <option>Choose a person</option>
            </Select>
          </Field>
          <Field label="Scrum Master" hint="Runs the Sprints and manages the team.">
            <Select>
              <option>Choose a person</option>
            </Select>
          </Field>
          <Button type="submit" size="lg">
            Create Project
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function Toggle({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="outline" size="sm" aria-pressed={pressed} onClick={onClick} className="aria-pressed:border-primary aria-pressed:text-primary">
      {children}
    </Button>
  );
}

function Preview() {
  const [needsYou, setNeedsYou] = useState(true);
  const [administrator, setAdministrator] = useState(true);
  const [empty, setEmpty] = useState(false);

  return (
    <div className="flex h-dvh">
      <aside className="flex w-60 shrink-0 flex-col gap-1 border-r bg-sidebar p-3 text-sm font-medium max-md:w-16">
        <span className="mb-3 px-3 py-2 font-semibold max-md:sr-only">NAK Scrum</span>
        {[
          ["Projects", FolderKanban],
          ["My Work", User],
          ["Waiting for Acceptance", CircleCheck],
          ["Notifications", Bell],
          ["People", Users],
        ].map(([label, Icon], index) => {
          const Mark = Icon as typeof User;
          return (
            <span key={label as string} className={cn("flex h-9 items-center gap-3 rounded-lg px-3", index === 0 ? "bg-primary text-primary-foreground" : "text-foreground/70")}>
              <Mark className="size-5 shrink-0" />
              <span className="truncate max-md:sr-only">{label as string}</span>
            </span>
          );
        })}
      </aside>

      <main className="min-w-0 flex-1 overflow-auto">
        <div className="flex flex-wrap items-center gap-2 border-b border-dashed bg-amber-50 px-6 py-2 text-xs">
          <span className="font-semibold">Preview controls</span>
          <Toggle pressed={needsYou} onClick={() => setNeedsYou(true)}>
            A: with "Needs you"
          </Toggle>
          <Toggle pressed={!needsYou} onClick={() => setNeedsYou(false)}>
            B: Projects only
          </Toggle>
          <Toggle pressed={administrator} onClick={() => setAdministrator(!administrator)}>
            Administrator
          </Toggle>
          <Toggle pressed={empty} onClick={() => setEmpty(!empty)}>
            No Projects
          </Toggle>
        </div>

        <div className="mx-auto max-w-6xl space-y-6 p-6 text-sm">
          <header className="flex flex-wrap items-center gap-3">
            <h1 className="mr-auto text-2xl font-semibold tracking-tight">{administrator ? "Projects" : "Your Projects"}</h1>
            <form className="relative w-64 max-w-full" onSubmit={(event) => event.preventDefault()}>
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Work Item key" placeholder="Open by key, such as NAK-12" className="h-9 bg-card pl-8" />
            </form>
            {administrator && <NewProject />}
          </header>

          {empty ? (
            <Card className="items-center px-6 py-12 text-center">
              <FolderKanban className="size-8 text-muted-foreground" />
              <p className="font-medium">You are not in any Project yet.</p>
              <p className="text-muted-foreground">{administrator ? "Create the first one with New Project." : "An Administrator or a Scrum Master can add you to one."}</p>
            </Card>
          ) : (
            <>
              {needsYou && <Attention />}
              <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                {projects.map((project) => (
                  <ProjectCard key={project.key} project={project} />
                ))}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
