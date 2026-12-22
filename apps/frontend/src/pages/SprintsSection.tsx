import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Sprint, type SprintContent } from "@nak/shared";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BurndownChart } from "@/pages/BurndownChart";
import { callApi, sprintsQuery } from "@/lib/api";
import { failureMessage, reportFailure } from "@/lib/refusal-messages";
import { pointsLabel } from "@/lib/labels";
import { timelineText } from "@/pages/AssignmentSection";
import { CloseSprintForm } from "@/pages/CloseSprintForm";
import { ClosedSprintSummary } from "@/pages/ClosedSprintSummary";
import { OrphanedWorkSection } from "@/pages/OrphanedWorkSection";
import { ScopeChangeForm } from "@/pages/ScopeChangeForm";
import { SprintForm } from "@/pages/SprintForm";

const stateLabels: Record<Sprint["state"], string> = { planned: "Planned", active: "Active", closed: "Closed" };

function SprintCard({ sprint, canPlan, projectId, plannedSprints }: { sprint: Sprint; canPlan: boolean; projectId: number; plannedSprints: Sprint[] }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canChange = canPlan && sprint.state === "planned";
  const canChangeScope = canPlan && sprint.state === "active";

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
  const failed = reportFailure(setError);

  const edit = useMutation({
    mutationFn: (content: SprintContent) => callApi(apiContract.editSprint, { id: sprint.id, body: content }),
    onSuccess: () => {
      setError(null);
      setEditing(false);
      return refresh();
    },
    onError: failed("The Sprint could not be saved."),
  });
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
    <li className="space-y-2 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium">{sprint.name}</h3>
        <Badge variant="outline">{stateLabels[sprint.state]}</Badge>
        <span>
          {sprint.startDate} to {sprint.endDate}
        </span>
        <Badge>{pointsLabel(sprint.totalStoryPoints)}</Badge>
        {canChange && !editing && (
          <Button size="xs" variant="outline" aria-label={`Edit ${sprint.name}`} onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
        {canChange && (
          <Button size="xs" aria-label={`Start ${sprint.name}`} disabled={start.isPending} onClick={() => start.mutate()}>
            Start Sprint
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      {editing ? (
        <SprintForm
          initial={sprint}
          submitLabel="Save Sprint"
          pending={edit.isPending}
          onSubmit={(content) => edit.mutate(content)}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <p>Goal: {sprint.goal}</p>
      )}
      {sprint.state !== "planned" && <BurndownChart sprint={sprint} />}
      {sprint.state === "closed" ? (
        <ClosedSprintSummary sprint={sprint} />
      ) : sprint.items.length === 0 ? (
        <p className="text-muted-foreground">No Stories or Bugs in this Sprint yet.</p>
      ) : (
        <ul aria-label={`Items in ${sprint.name}`} className="divide-y rounded-md border">
          {sprint.items.map((item) => (
            <li key={item.key} className="flex flex-wrap items-center gap-2 p-2">
              <Badge variant="outline">{item.type === "story" ? "Story" : "Bug"}</Badge>
              <Link to="/work-items/$key" params={{ key: item.key }} className="underline">
                {item.key}
              </Link>
              <span className="grow">{item.title}</span>
              {item.tasks.length > 0 && (
                <span className="text-muted-foreground">
                  {item.tasks.length} {item.tasks.length === 1 ? "Task" : "Tasks"}
                </span>
              )}
              <Badge variant="outline">{item.storyPoints === null ? "Not estimated" : pointsLabel(item.storyPoints)}</Badge>
              <span>{item.assignee ? item.assignee.name : "Not assigned"}</span>
              <span>{timelineText(item.timeline)}</span>
              {(canChange || (canChangeScope && item.status !== "done")) && (
                <Button
                  size="xs"
                  variant="outline"
                  aria-label={`Take ${item.key} out of ${sprint.name}`}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(item.key)}
                >
                  Take out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canChangeScope && <ScopeChangeForm sprint={sprint} projectId={projectId} />}
      {canChangeScope && <CloseSprintForm sprint={sprint} plannedSprints={plannedSprints} projectId={projectId} />}
    </li>
  );
}

export function SprintsSection({ projectId }: { projectId: number }) {
  const queryClient = useQueryClient();
  const { data } = useQuery(sprintsQuery(projectId));
  const [error, setError] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);

  const create = useMutation({
    mutationFn: (content: SprintContent) => callApi(apiContract.createSprint, { id: projectId, body: content }),
    onSuccess: () => {
      setError(null);
      setFormVersion((version) => version + 1);
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    },
    onError: (failure) =>
      setError(failureMessage(failure, "The Sprint could not be created.")),
  });

  if (!data) return null;

  return (
    <section className="space-y-3 wrap-anywhere">
      <h2 className="font-semibold">Sprints</h2>
      {data.sprints.length === 0 ? (
        <p className="text-sm">The Project has no Sprints yet.</p>
      ) : (
        <ul aria-label="Sprints" className="divide-y rounded-md border">
          {data.sprints.map((sprint) => (
            <SprintCard
              key={sprint.id}
              sprint={sprint}
              canPlan={data.canPlan}
              projectId={projectId}
              plannedSprints={data.sprints.filter((candidate) => candidate.state === "planned")}
            />
          ))}
        </ul>
      )}
      {data.canPlan && <OrphanedWorkSection projectId={projectId} />}
      {data.canPlan && (
        <div className="space-y-3">
          <h3 className="font-medium">New Sprint</h3>
          {error && (
            <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              {error}
            </p>
          )}
          <SprintForm
            key={formVersion}
            submitLabel="Create Sprint"
            pending={create.isPending}
            onSubmit={(content) => create.mutate(content)}
          />
        </div>
      )}
    </section>
  );
}
