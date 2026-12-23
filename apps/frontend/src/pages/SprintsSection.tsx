import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Project, type Sprint, type SprintContent, type SprintItem } from "@nak/shared";
import { ChevronRight, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { TypeIcon } from "@/components/TypeIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { BurndownChart } from "@/pages/BurndownChart";
import { callApi, sprintsQuery } from "@/lib/api";
import { pointsLabel, statusLabels } from "@/lib/labels";
import { shortDate } from "@/lib/phnom-penh-time";
import { failureMessage, reportFailure } from "@/lib/refusal-messages";
import { daysLeft, pointsProgress } from "@/lib/sprint-progress";
import { statusTones } from "@/lib/status-tones";
import { cn } from "@/lib/utils";
import { CloseSprintForm } from "@/pages/CloseSprintForm";
import { ClosedSprintSummary } from "@/pages/ClosedSprintSummary";
import { OrphanedWorkSection } from "@/pages/OrphanedWorkSection";
import { ScopeChangeForm } from "@/pages/ScopeChangeForm";
import { SprintForm } from "@/pages/SprintForm";
import { SprintSheet } from "@/pages/SprintSheet";

const sprintDates = (sprint: Sprint) => `${shortDate(sprint.startDate)} to ${shortDate(sprint.endDate)}`;

const PanelError = ({ children }: { children: string | null }) =>
  children && (
    <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
      {children}
    </p>
  );

function useRefresh(projectId: number) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
}

function SprintSaveForm({ projectId, sprint, onSaved }: { projectId: number; sprint?: Sprint; onSaved: () => void }) {
  const refresh = useRefresh(projectId);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (content: SprintContent) => {
      if (sprint) await callApi(apiContract.editSprint, { id: sprint.id, body: content });
      else await callApi(apiContract.createSprint, { id: projectId, body: content });
    },
    onSuccess: async () => {
      await refresh();
      onSaved();
    },
    onError: (failure) => setError(failureMessage(failure, sprint ? "The Sprint could not be saved." : "The Sprint could not be created.")),
  });

  return (
    <div className="space-y-3">
      <PanelError>{error}</PanelError>
      <SprintForm initial={sprint} submitLabel={sprint ? "Save Sprint" : "Create Sprint"} pending={save.isPending} onSubmit={(content) => save.mutate(content)} />
    </div>
  );
}

function ItemRow({ item, action }: { item: SprintItem; action?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
      <TypeIcon type={item.type} />
      <span className="min-w-48 flex-1">
        <Link to="/work-items/$key" params={{ key: item.key }} className="mr-2 text-muted-foreground hover:underline">
          {item.key}
        </Link>
        {item.title}
      </span>
      {item.tasks.length > 0 && (
        <span className="text-muted-foreground">
          {item.tasks.length} {item.tasks.length === 1 ? "Task" : "Tasks"}
        </span>
      )}
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className={cn("size-2 rounded-full", statusTones[item.status].dot)} />
        {statusLabels[item.status]}
      </span>
      <Badge variant="secondary">{item.storyPoints === null ? "Not estimated" : pointsLabel(item.storyPoints)}</Badge>
      <span className="flex min-w-0 items-center gap-2">
        <Avatar name={item.assignee?.name ?? null} />
        {item.assignee ? item.assignee.name : "Not assigned"}
      </span>
      <span className="text-muted-foreground">{item.timeline ? `${shortDate(item.timeline.startDate)} to ${shortDate(item.timeline.dueDate)}` : "No Timeline"}</span>
      {action}
    </li>
  );
}

function AcceptedPoints({ sprint }: { sprint: Sprint }) {
  const { accepted, total } = pointsProgress(sprint.items);
  return (
    <div>
      <p>
        <span className="text-3xl font-semibold tabular-nums">{accepted}</span> <span className="text-muted-foreground">of {total} points accepted</span>
      </p>
      <Progress aria-label="Accepted points" value={accepted} max={total || 1} className="mt-2 **:data-[slot=progress-indicator]:bg-emerald-500 **:data-[slot=progress-track]:h-1.5" />
    </div>
  );
}

function OpenSprintCard({ sprint, canPlan, projectId, plannedSprints }: { sprint: Sprint; canPlan: boolean; projectId: number; plannedSprints: Sprint[] }) {
  const refresh = useRefresh(projectId);
  const [error, setError] = useState<string | null>(null);
  const active = sprint.state === "active";
  const left = daysLeft(sprint.endDate);
  const failed = reportFailure(setError);

  const start = useMutation({
    mutationFn: () => callApi(apiContract.startSprint, { id: sprint.id }),
    onSuccess: () => {
      setError(null);
      return refresh();
    },
    onError: failed("The Sprint could not be started."),
  });
  const remove = useMutation({
    mutationFn: (key: string) => callApi(apiContract.removeFromSprint, { id: sprint.id, body: { key } }),
    onSuccess: () => {
      setError(null);
      return refresh();
    },
    onError: failed("The item could not be moved out of the Sprint."),
  });

  return (
    <section aria-label={sprint.name}>
      <Card className="gap-3 pb-0">
        <div className="flex flex-wrap items-start gap-3 px-4">
          <div className="min-w-48 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">{sprint.name}</h2>
              <Badge variant={active ? "default" : "outline"}>{active ? "Active" : "Planned"}</Badge>
              <span className="text-muted-foreground">
                {sprintDates(sprint)} ·{" "}
                {active ? (left > 0 ? `${left} ${left === 1 ? "day" : "days"} left` : "The Sprint has ended") : pointsLabel(sprint.totalStoryPoints)}
              </span>
            </div>
            <p className="text-muted-foreground">{sprint.goal}</p>
          </div>
          {canPlan && active && (
            <>
              <SprintSheet title={`Add a Ready item to ${sprint.name}`} trigger="Add item" triggerProps={{ variant: "outline", "aria-label": `Add item to ${sprint.name}` }}>
                {(close) => <ScopeChangeForm sprint={sprint} projectId={projectId} onAdded={close} />}
              </SprintSheet>
              <SprintSheet title={`Close ${sprint.name}`} trigger="Close Sprint" triggerProps={{ variant: "outline", "aria-label": `Close ${sprint.name}` }}>
                {() => <CloseSprintForm sprint={sprint} plannedSprints={plannedSprints} projectId={projectId} />}
              </SprintSheet>
            </>
          )}
          {canPlan && !active && (
            <>
              <SprintSheet title={`Edit ${sprint.name}`} trigger="Edit" triggerProps={{ variant: "outline", "aria-label": `Edit ${sprint.name}` }}>
                {(close) => <SprintSaveForm projectId={projectId} sprint={sprint} onSaved={close} />}
              </SprintSheet>
              <Button aria-label={`Start ${sprint.name}`} disabled={start.isPending} onClick={() => start.mutate()}>
                Start Sprint
              </Button>
            </>
          )}
        </div>
        {error && (
          <div className="px-4">
            <PanelError>{error}</PanelError>
          </div>
        )}
        {active && (
          <div className="grid items-start gap-4 px-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
            <AcceptedPoints sprint={sprint} />
            <BurndownChart sprint={sprint} />
          </div>
        )}
        {sprint.items.length === 0 ? (
          <p className="border-t px-4 py-3 text-muted-foreground">No Stories or Bugs in this Sprint yet.</p>
        ) : (
          <ul aria-label={`Items in ${sprint.name}`} className="divide-y border-t">
            {sprint.items.map((item) => (
              <ItemRow
                key={item.key}
                item={item}
                action={
                  canPlan &&
                  !(active && item.status === "done") && (
                    <Button size="xs" variant="ghost" aria-label={`Take ${item.key} out of ${sprint.name}`} disabled={remove.isPending} onClick={() => remove.mutate(item.key)}>
                      Take out
                    </Button>
                  )
                }
              />
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

function ClosedSprintCard({ sprint }: { sprint: Sprint }) {
  // * The content is built only once unfolded, so a long history does not request every Burndown at once.
  const [open, setOpen] = useState(false);

  return (
    <section aria-label={sprint.name}>
      <details className="group rounded-xl bg-card ring-1 ring-foreground/10" onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary className="flex cursor-pointer flex-wrap items-center gap-2 rounded-xl p-4">
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 group-open:rotate-90" />
          <h2 className="min-w-0 text-base font-semibold">{sprint.name}</h2>
          <Badge variant="secondary">Closed</Badge>
          <span className="text-muted-foreground">
            {sprintDates(sprint)} · {pointsLabel(sprint.closing?.acceptedStoryPoints ?? 0)} accepted
          </span>
        </summary>
        {open && (
          <div className="space-y-3 px-4 pb-4">
            <p className="text-muted-foreground">{sprint.goal}</p>
            <ClosedSprintSummary sprint={sprint} />
            <BurndownChart sprint={sprint} />
          </div>
        )}
      </details>
    </section>
  );
}

export function SprintsSection({ project }: { project: Project }) {
  const projectId = project.id;
  const { data } = useQuery(sprintsQuery(projectId));

  const inState = (state: Sprint["state"]) => (data?.sprints ?? []).filter((sprint) => sprint.state === state).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const planned = inState("planned");
  const open = [...inState("active"), ...planned];
  const closed = inState("closed").reverse();

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 text-sm wrap-anywhere">
      <PageHeader
        project={project}
        title="Sprints"
        actions={
          data?.canPlan && (
            <SprintSheet
              title="New Sprint"
              trigger={
                <>
                  <Plus /> New Sprint
                </>
              }
              triggerProps={{ size: "lg" }}
            >
              {(close) => <SprintSaveForm projectId={projectId} onSaved={close} />}
            </SprintSheet>
          )
        }
      />
      {data?.canPlan && <OrphanedWorkSection projectId={projectId} />}
      {data?.sprints.length === 0 && <p>The Project has no Sprints yet.</p>}
      {open.map((sprint) => (
        <OpenSprintCard key={sprint.id} sprint={sprint} canPlan={data!.canPlan} projectId={projectId} plannedSprints={planned} />
      ))}
      {closed.map((sprint) => (
        <ClosedSprintCard key={sprint.id} sprint={sprint} />
      ))}
    </div>
  );
}
