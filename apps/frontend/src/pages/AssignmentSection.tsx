import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type PersonRef, type SprintReference, type Timeline, type WorkItem } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { callApi, projectQuery, RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";

type Props = {
  workItemKey: string;
  projectId: number;
  assignee: PersonRef | null;
  timeline: Timeline | null;
  sprint: SprintReference | null;
  canAssign: boolean;
};

export const timelineText = (timeline: Timeline | null) =>
  timeline ? `${timeline.startDate} to ${timeline.dueDate}` : "Not set";

function TimelineForm({ timeline, pending, onSubmit }: { timeline: Timeline | null; pending: boolean; onSubmit: (timeline: Timeline) => void }) {
  const [startDate, setStartDate] = useState(timeline?.startDate ?? "");
  const [dueDate, setDueDate] = useState(timeline?.dueDate ?? "");

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit({ startDate, dueDate });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1">
        <span className="font-medium">Timeline start date</span>
        <Input required type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">Timeline due date</span>
        <Input required type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
      </label>
      <Button type="submit" disabled={pending}>
        Save Timeline
      </Button>
    </form>
  );
}

export function AssignmentSection({ workItemKey, projectId, assignee, timeline, sprint, canAssign }: Props) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const { data: project } = useQuery({ ...projectQuery(projectId), enabled: canAssign });
  const teamMembers = project?.members.filter((member) => member.role === "team_member") ?? [];

  const done = (updated: WorkItem) => {
    setError(null);
    queryClient.setQueryData(workItemQuery(workItemKey).queryKey, updated);
    return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
  };
  const failed = (fallback: string) => (failure: Error) =>
    setError(failure instanceof RefusalError ? refusalMessage(failure.refusal, failure.details) : fallback);

  const assign = useMutation({
    mutationFn: (assigneeId: number) => callApi(apiContract.assignWorkItem, { id: workItemKey, body: { assigneeId } }),
    onSuccess: done,
    onError: failed("The Assignee could not be saved."),
  });
  const setTimeline = useMutation({
    mutationFn: (dates: Timeline) => callApi(apiContract.setTimeline, { id: workItemKey, body: dates }),
    onSuccess: done,
    onError: failed("The Timeline could not be saved."),
  });

  return (
    <section aria-labelledby="assignment-heading" className="space-y-2 text-sm">
      <h2 id="assignment-heading" className="font-semibold">
        Assignee and Timeline
      </h2>
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      {canAssign ? (
        <label className="flex max-w-xs flex-col gap-1">
          <span className="font-medium">Assignee</span>
          <Select
            value={assignee ? String(assignee.id) : ""}
            disabled={assign.isPending || !project}
            onChange={(event) => assign.mutate(Number(event.target.value))}
          >
            {!assignee && (
              <option value="" disabled>
                Not assigned
              </option>
            )}
            {assignee && !teamMembers.some((member) => member.personId === assignee.id) && (
              <option value={assignee.id} disabled>
                {assignee.name}
              </option>
            )}
            {teamMembers.map((member) => (
              <option key={member.personId} value={member.personId}>
                {member.name}
              </option>
            ))}
          </Select>
        </label>
      ) : (
        <p>Assignee: {assignee ? assignee.name : "Not assigned"}</p>
      )}
      {canAssign && sprint ? (
        <TimelineForm key={timelineText(timeline)} timeline={timeline} pending={setTimeline.isPending} onSubmit={(dates) => setTimeline.mutate(dates)} />
      ) : (
        <p>Timeline: {timelineText(timeline)}</p>
      )}
      {canAssign && !sprint && <p>Put this item in a Sprint to set its Timeline.</p>}
    </section>
  );
}
