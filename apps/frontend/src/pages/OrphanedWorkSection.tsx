import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type OrphanReason } from "@nak/shared";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { callApi, projectQuery, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";

const reasonLabels: Record<OrphanReason, string> = {
  deactivated: "was deactivated",
  removed: "left the Project",
};

const typeLabels = { story: "Story", bug: "Bug", task: "Task" } as const;

export function OrphanedWorkSection({ projectId }: { projectId: number }) {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["projects", projectId, "orphaned-work"],
    queryFn: () => callApi(apiContract.listOrphanedWork, { id: projectId }),
  });
  const { data: project } = useQuery(projectQuery(projectId));
  const [error, setError] = useState<string | null>(null);

  const reassign = useMutation({
    mutationFn: (move: { key: string; assigneeId: number }) =>
      callApi(apiContract.assignWorkItem, { id: move.key, body: { assigneeId: move.assigneeId } }),
    onSuccess: () => {
      setError(null);
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    },
    onError: (failure) =>
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal, failure.details) : "The Assignee could not be saved."),
  });

  if (!data || data.items.length === 0) return null;

  const teamMembers = project?.members.filter((member) => member.role === "team_member") ?? [];

  return (
    <section className="space-y-2 text-sm">
      <h2 className="font-semibold">Open work without an active Assignee</h2>
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      <ul aria-label="Open work without an active Assignee" className="divide-y rounded-md border">
        {data.items.map((item) => (
          <li key={item.key} className="flex flex-wrap items-center gap-2 p-2">
            <Badge variant="outline">{typeLabels[item.type]}</Badge>
            <Link to="/work-items/$key" params={{ key: item.key }} className="underline">
              {item.key}
            </Link>
            <span className="grow">{item.title}</span>
            {item.sprint && <span className="text-muted-foreground">{item.sprint.name}</span>}
            <span>
              {item.assignee.name} {reasonLabels[item.reason]}
            </span>
            <Select
              aria-label={`Reassign ${item.key}`}
              value=""
              disabled={reassign.isPending || !project}
              onChange={(event) => reassign.mutate({ key: item.key, assigneeId: Number(event.target.value) })}
            >
              <option value="" disabled>
                Reassign to
              </option>
              {teamMembers.map((member) => (
                <option key={member.personId} value={member.personId}>
                  {member.name}
                </option>
              ))}
            </Select>
          </li>
        ))}
      </ul>
    </section>
  );
}
