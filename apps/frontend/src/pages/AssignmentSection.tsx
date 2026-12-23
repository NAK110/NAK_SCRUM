import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type PersonRef, type SprintReference, type Timeline, type WorkItem } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { callApi, projectQuery, workItemQuery } from "@/lib/api";
import { reportFailure } from "@/lib/refusal-messages";
import { Property } from "@/pages/DetailsColumn";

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
    <form onSubmit={submit} className="flex flex-col items-start gap-1">
      <Input required type="date" aria-label="Timeline start date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      <Input required type="date" aria-label="Timeline due date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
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
  const failed = reportFailure(setError);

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
    <>
      <Property label="Assignee">
        {canAssign ? (
          <Select
            aria-label="Assignee"
            className="w-full"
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
        ) : (
          (assignee?.name ?? "Not assigned")
        )}
      </Property>
      <Property label="Timeline">
        {canAssign && sprint ? (
          <TimelineForm key={timelineText(timeline)} timeline={timeline} pending={setTimeline.isPending} onSubmit={(dates) => setTimeline.mutate(dates)} />
        ) : (
          timelineText(timeline)
        )}
        {canAssign && !sprint && <p className="text-muted-foreground">Put this item in a Sprint to set its Timeline.</p>}
        {error && (
          <p role="alert" className="mt-2 rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
            {error}
          </p>
        )}
      </Property>
    </>
  );
}
