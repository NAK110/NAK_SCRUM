// ! Throwaway shell shared by the page previews. Delete it with them.
import { Bell, CircleCheck, FolderKanban, IterationCw, MessagesSquare, User, Users, UsersRound } from "lucide-react";
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { cn } from "@/lib/utils";
import "@/index.css";

const nav = [
  ["Projects", FolderKanban],
  ["My Work", User],
  ["Waiting for Acceptance", CircleCheck],
  ["Notifications", Bell],
  ["People", Users],
  ["Sprints", IterationCw],
  ["Retrospective", MessagesSquare],
  ["Members", UsersRound],
] as const;

export function Shell({ active, children }: { active: string; children: ReactNode }) {
  return (
    <div className="flex h-dvh">
      <aside className="flex w-60 shrink-0 flex-col gap-1 border-r bg-sidebar p-3 text-sm font-medium max-md:w-16">
        <span className="mb-3 px-3 py-2 font-semibold max-md:sr-only">NAK Scrum</span>
        {nav.map(([label, Icon]) => (
          <span key={label} className={cn("flex h-9 items-center gap-3 rounded-lg px-3", label === active ? "bg-primary text-primary-foreground" : "text-foreground/70")}>
            <Icon className="size-5 shrink-0" />
            <span className="truncate max-md:sr-only">{label}</span>
          </span>
        ))}
      </aside>
      <main className="min-w-0 flex-1 overflow-auto text-sm">{children}</main>
    </div>
  );
}

export function Header({ crumb, title, children }: { crumb?: string; title: string; children?: ReactNode }) {
  return (
    <header className="space-y-1">
      {crumb && <p className="text-xs text-muted-foreground">Projects / {crumb}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold tracking-tight">{title}</h1>
        {children}
      </div>
    </header>
  );
}

export function mount(page: ReactNode) {
  createRoot(document.getElementById("root")!).render(<StrictMode>{page}</StrictMode>);
}
