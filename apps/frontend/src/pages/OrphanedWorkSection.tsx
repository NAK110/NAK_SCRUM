import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type OrphanReason } from "@nak/shared";
import { useState } from "react";
import { TypeIcon } from "@/components/TypeIcon";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { callApi, projectQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";

const reasonLabels: Record<OrphanReason, string> = {
  deactivated: "was deactivated",
  removed: "left the Project",
};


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
      setError(failureMessage(failure, "The Assignee could not be saved.")),
  });

  if (!data || data.items.length === 0) return null;

  const teamMembers = project?.members.filter((member) => member.role === "team_member") ?? [];

  return (
    <section>
      <Card className="gap-2 bg-amber-50 px-4 ring-amber-300">
        <h2 className="font-semibold">Open work without an active Assignee</h2>
        {error && (
          <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
            {error}
          </p>
        )}
        <ul aria-label="Open work without an active Assignee" className="divide-y divide-amber-200">
          {data.items.map((item) => (
            <li key={item.key} className="flex flex-wrap items-center gap-3 py-2">
              <TypeIcon type={item.type} />
              <span className="min-w-48 flex-1">
                <Link to="/work-items/$key" params={{ key: item.key }} className="mr-2 text-muted-foreground hover:underline">
                  {item.key}
                </Link>
                {item.title}
              </span>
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
      </Card>
    </section>
  );
}
