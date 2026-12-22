import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type Sprint } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { backlogQuery, callApi, projectQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";

export function ScopeChangeForm({ sprint, projectId }: { sprint: Sprint; projectId: number }) {
  const queryClient = useQueryClient();
  const { data: backlog } = useQuery(backlogQuery(projectId));
  const { data: project } = useQuery(projectQuery(projectId));
  const [key, setKey] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: () =>
      callApi(apiContract.addToSprint, {
        id: sprint.id,
        body: { key, assigneeId: Number(assigneeId), timeline: { startDate, dueDate } },
      }),
    onSuccess: () => {
      setError(null);
      setKey("");
      setAssigneeId("");
      setStartDate("");
      setDueDate("");
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    },
    onError: (failure) =>
      setError(failureMessage(failure, "The item could not be added to the Sprint.")),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    add.mutate();
  }

  const readyItems = backlog?.items.filter((item) => item.ready) ?? [];
  const teamMembers = project?.members.filter((member) => member.role === "team_member") ?? [];

  return (
    <form onSubmit={submit} aria-label={`Add an item to ${sprint.name}`} className="space-y-2">
      <h4 className="font-medium">Add a Ready item to {sprint.name}</h4>
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex max-w-full flex-col gap-1">
          <span className="font-medium">Item to add</span>
          <Select required value={key} onChange={(event) => setKey(event.target.value)}>
            <option value="">{readyItems.length === 0 ? "No Ready item in the Backlog" : "Choose a Ready item"}</option>
            {readyItems.map((item) => (
              <option key={item.key} value={item.key}>
                {item.key} {item.title}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex max-w-full flex-col gap-1">
          <span className="font-medium">Assignee of the new item</span>
          <Select required value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
            <option value="">Choose a Team Member</option>
            {teamMembers.map((member) => (
              <option key={member.personId} value={member.personId}>
                {member.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">New item start date</span>
          <Input required type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">New item due date</span>
          <Input required type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <Button type="submit" className="h-auto min-h-8 max-w-full py-1 whitespace-normal" disabled={add.isPending}>
          {`Add to ${sprint.name}`}
        </Button>
      </div>
    </form>
  );
}
