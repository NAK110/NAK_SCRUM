import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiContract, type Sprint } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { callApi } from "@/lib/api";
import { statusLabels } from "@/lib/labels";
import { failureMessage } from "@/lib/refusal-messages";

const backlogChoice = "backlog";

export function CloseSprintForm({ sprint, plannedSprints, projectId }: { sprint: Sprint; plannedSprints: Sprint[]; projectId: number }) {
  const queryClient = useQueryClient();
  const unfinished = sprint.items.filter((item) => item.status !== "done");
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const close = useMutation({
    mutationFn: () =>
      callApi(apiContract.closeSprint, {
        id: sprint.id,
        body: {
          destinations: unfinished
            .filter((item) => choices[item.key])
            .map((item) => ({ key: item.key, sprintId: choices[item.key] === backlogChoice ? null : Number(choices[item.key]) })),
        },
      }),
    onSuccess: () => {
      setError(null);
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    },
    onError: (failure) =>
      setError(failureMessage(failure, "The Sprint could not be closed.")),
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    close.mutate();
  }

  return (
    <form onSubmit={submit} aria-label={`Close ${sprint.name}`} className="space-y-2">
      <h4 className="font-medium">Close {sprint.name}</h4>
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      {unfinished.length === 0 ? (
        <p>Every item is Done. Nothing needs a destination.</p>
      ) : (
        <>
          <p>Choose where each unfinished item goes. An item in In Review counts as unfinished. Items sent to the Backlog go to the top.</p>
          <ul aria-label={`Unfinished items in ${sprint.name}`} className="divide-y rounded-md border">
            {unfinished.map((item) => (
              <li key={item.key} className="flex flex-wrap items-center gap-2 p-2">
                <span>{item.key}</span>
                <span className="grow">{item.title}</span>
                <span>{statusLabels[item.status]}</span>
                <Select
                  className="max-w-full"
                  aria-label={`Destination of ${item.key}`}
                  value={choices[item.key] ?? ""}
                  onChange={(event) => setChoices((current) => ({ ...current, [item.key]: event.target.value }))}
                >
                  <option value="">Choose a destination</option>
                  <option value={backlogChoice}>Top of the Backlog</option>
                  {plannedSprints.map((planned) => (
                    <option key={planned.id} value={planned.id}>
                      {planned.name}
                    </option>
                  ))}
                </Select>
              </li>
            ))}
          </ul>
        </>
      )}
      <Button type="submit" className="h-auto min-h-8 max-w-full py-1 whitespace-normal" disabled={close.isPending}>
        {`Close ${sprint.name}`}
      </Button>
    </form>
  );
}
