import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { Project } from "@nak/shared";
import { IterationCw, Kanban, ListOrdered } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { boardQuery } from "@/lib/api";
import { roleLabels } from "@/lib/labels";
import { shortDate } from "@/lib/phnom-penh-time";
import { failureMessage } from "@/lib/refusal-messages";
import { daysLeft, pointsProgress } from "@/lib/sprint-progress";

const links = [
  { label: "Board", to: "/projects/$projectId/board", Icon: Kanban },
  { label: "Backlog", to: "/projects/$projectId/backlog", Icon: ListOrdered },
  { label: "Sprints", to: "/projects/$projectId/sprints", Icon: IterationCw },
] as const;

function ActiveSprint({ projectId }: { projectId: number }) {
  const { data: board, error } = useQuery({ ...boardQuery(projectId), retry: false });

  if (error) {
    return (
      <p role="alert" className="flex-1">
        {failureMessage(error, "The Sprint could not be loaded.")}
      </p>
    );
  }
  if (!board) return <div className="flex-1" />;
  const { sprint, cards } = board;
  if (!sprint) return <p className="flex-1 rounded-lg border border-dashed p-3 text-muted-foreground">No active Sprint.</p>;

  const { accepted, total } = pointsProgress(cards);
  const left = daysLeft(sprint.endDate);
  return (
    <div className="flex flex-1 flex-col gap-2 wrap-anywhere">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="min-w-0">
          <span className="font-medium">{sprint.name}</span>
          <span className="text-muted-foreground">
            {" "}
            · {shortDate(sprint.startDate)} to {shortDate(sprint.endDate)}
          </span>
        </p>
        {left > 0 ? (
          <p className="text-muted-foreground">{left === 1 ? "1 day left" : `${left} days left`}</p>
        ) : (
          <Badge variant="destructive">Sprint has ended</Badge>
        )}
      </div>
      <p className="flex-1 text-muted-foreground">{sprint.goal}</p>
      <Progress aria-label="Accepted points" value={accepted} max={total || 1} className="**:data-[slot=progress-indicator]:bg-emerald-500 **:data-[slot=progress-track]:h-1.5" />
      <p className="text-muted-foreground">
        <span className="font-medium text-foreground tabular-nums">{accepted}</span> of {total} points accepted
      </p>
    </div>
  );
}

export function ProjectCard({ project }: { project: Project }) {
  const params = { projectId: String(project.id) };
  const titleId = `project-${project.id}`;

  return (
    <Card role="article" aria-labelledby={titleId} className="min-w-0 gap-4 px-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary/10 text-xs font-semibold text-primary">
          {project.key.slice(0, 4)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="font-semibold wrap-anywhere">
            <Link to="/projects/$projectId/backlog" params={params} aria-label={`${project.key} ${project.name}`} className="hover:underline">
              {project.name}
            </Link>
          </h2>
          <p className="text-muted-foreground">{project.myRole ? `You are ${roleLabels[project.myRole]}` : "You are not a member"}</p>
        </div>
      </div>

      <ActiveSprint projectId={project.id} />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <ul aria-label="Members" className="flex flex-wrap -space-x-1.5">
          {project.members.map((member) => (
            <li key={member.personId} title={member.name}>
              <Avatar name={member.name} className="size-7 ring-2 ring-card" />
              <span className="sr-only">{member.name}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-1">
          {links.map(({ label, to, Icon }) => (
            <Link key={label} to={to} params={params} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <Icon />
              {label}
            </Link>
          ))}
        </div>
      </div>
    </Card>
  );
}
