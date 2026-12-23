import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { CircleCheck, FolderKanban, IterationCw, Kanban, ListOrdered, LogOut, MessagesSquare, PanelLeft, User, Users, UsersRound, Bell } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { CreateWorkItem } from "@/components/CreateWorkItem";
import { authClient, configQuery, meQuery, notificationsQuery, projectsQuery } from "@/lib/api";
import { cn } from "@/lib/utils";

const itemClass = "flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-transform duration-150 ease-out active:scale-[0.97]";
const linkProps = {
  className: itemClass,
  activeProps: { className: "bg-primary text-primary-foreground" },
  inactiveProps: { className: "text-foreground/70 hover:bg-muted" },
  activeOptions: { exact: true, includeSearch: false },
};

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me } = useQuery(meQuery);
  if (!me) return children;
  return <SignedInShell name={me.person.name} isAdministrator={me.person.isAdministrator}>{children}</SignedInShell>;
}

function SignedInShell({ name, isAdministrator, children }: { name: string; isAdministrator: boolean; children: ReactNode }) {
  const { data: config } = useQuery(configQuery);
  const { data: projects } = useQuery(projectsQuery);
  const { data: notifications } = useQuery({ ...notificationsQuery, retry: false });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const unread = notifications?.unreadCount ?? 0;
  // * Labels stay in the accessibility tree when hidden, so a collapsed or narrow sidebar keeps its link names.
  const label = collapsed ? "sr-only" : "max-md:sr-only";

  async function signOut() {
    await authClient.signOut();
    queryClient.clear();
    await navigate({ to: "/sign-in" });
  }

  return (
    <div className="flex h-dvh">
      <aside className={cn("flex shrink-0 flex-col gap-1 overflow-y-auto border-r bg-sidebar p-3 max-md:w-16", collapsed ? "w-16" : "w-60")}>
        <div className="mb-3 flex h-9 items-center justify-between gap-2">
          <span className={cn("truncate px-2 font-semibold", label)}>{config?.appName}</span>
          <button type="button" aria-label="Toggle sidebar" aria-expanded={!collapsed} className="rounded-md p-3 hover:bg-muted max-md:hidden" onClick={() => setCollapsed(!collapsed)}>
            <PanelLeft className="size-4" />
          </button>
        </div>

        {!!projects?.projects.length && <CreateWorkItem projects={projects.projects} className="mb-2 h-9 shrink-0 gap-3" labelClassName={label} />}

        <nav aria-label="Main" className="flex flex-col gap-1">
          <Link to="/" title="Projects" {...linkProps}>
            <FolderKanban className="size-5 shrink-0" />
            <span className={label}>Projects</span>
          </Link>
          <Link to="/my-work" title="My Work" {...linkProps}>
            <User className="size-5 shrink-0" />
            <span className={label}>My Work</span>
          </Link>
          <Link to="/awaiting-acceptance" title="Waiting for Acceptance" {...linkProps}>
            <CircleCheck className="size-5 shrink-0" />
            <span className={cn("truncate", label)}>Waiting for Acceptance</span>
          </Link>
          <Link to="/notifications" title="Notifications" {...linkProps} className={cn(itemClass, "relative")}>
            <Bell className="size-5 shrink-0" />
            <span className={label}>Notifications</span>
            {unread > 0 && (
              <span aria-label={`${unread} unread`} className={cn("ml-auto rounded-full bg-destructive px-1.5 text-xs text-white max-md:absolute max-md:top-0 max-md:right-0", collapsed && "absolute top-0 right-0")}>
                {unread}
              </span>
            )}
          </Link>
          {isAdministrator && (
            <Link to="/people" title="People" {...linkProps}>
              <Users className="size-5 shrink-0" />
              <span className={label}>People</span>
            </Link>
          )}

          {projects?.projects.map((project) => (
            <div key={project.id} className="mt-3 flex flex-col gap-1">
              <span className={cn("truncate px-3 text-xs font-medium text-muted-foreground uppercase", label)}>{project.name}</span>
              <Link to="/projects/$projectId/board" params={{ projectId: String(project.id) }} aria-label={`${project.key} Board`} title={`${project.key} Board`} {...linkProps}>
                <Kanban className="size-5 shrink-0" />
                <span className={label}>Board</span>
              </Link>
              <Link to="/projects/$projectId/backlog" params={{ projectId: String(project.id) }} aria-label={`${project.key} Backlog`} title={`${project.key} Backlog`} {...linkProps}>
                <ListOrdered className="size-5 shrink-0" />
                <span className={label}>Backlog</span>
              </Link>
              <Link to="/projects/$projectId/sprints" params={{ projectId: String(project.id) }} aria-label={`${project.key} Sprints`} title={`${project.key} Sprints`} {...linkProps}>
                <IterationCw className="size-5 shrink-0" />
                <span className={label}>Sprints</span>
              </Link>
              <Link to="/projects/$projectId/retrospective" params={{ projectId: String(project.id) }} aria-label={`${project.key} Retrospective`} title={`${project.key} Retrospective`} {...linkProps}>
                <MessagesSquare className="size-5 shrink-0" />
                <span className={label}>Retrospective</span>
              </Link>
              <Link to="/projects/$projectId/members" params={{ projectId: String(project.id) }} aria-label={`${project.key} Members`} title={`${project.key} Members`} {...linkProps}>
                <UsersRound className="size-5 shrink-0" />
                <span className={label}>Members</span>
              </Link>
            </div>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-1 pt-3">
          <div className="flex items-center gap-2 px-2">
            <Avatar name={name} className="size-7" />
            <span className={cn("truncate text-sm font-medium", label)}>{name}</span>
          </div>
          <button type="button" title="Sign out" className={cn(itemClass, "text-foreground/70 hover:bg-muted")} onClick={signOut}>
            <LogOut className="size-5 shrink-0" />
            <span className={label}>Sign out</span>
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-auto">{children}</main>
    </div>
  );
}
