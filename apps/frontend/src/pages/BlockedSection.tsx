import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiContract, type WorkItem } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { callApi, RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BlockedMark } from "@/pages/WorkMarks";

type Props = { workItemKey: string; projectId: number; blockedReason: string | null; canSetBlocked: boolean };

export function BlockedSection({ workItemKey, projectId, blockedReason, canSetBlocked }: Props) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const done = (updated: WorkItem) => {
    setError(null);
    setReason("");
    queryClient.setQueryData(workItemQuery(workItemKey).queryKey, updated);
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ["projects", projectId] }),
      queryClient.invalidateQueries({ queryKey: ["my-work"] }),
    ]);
  };
  const failed = (fallback: string) => (failure: Error) =>
    setError(failure instanceof RefusalError ? refusalMessage(failure.refusal, failure.details) : fallback);

  const mark = useMutation({
    mutationFn: () => callApi(apiContract.markBlocked, { id: workItemKey, body: { reason } }),
    onSuccess: done,
    onError: failed("The Blocked mark could not be set."),
  });
  const remove = useMutation({
    mutationFn: () => callApi(apiContract.removeBlocked, { id: workItemKey }),
    onSuccess: done,
    onError: failed("The Blocked mark could not be removed."),
  });

  if (blockedReason === null && !canSetBlocked) return null;

  function submit(event: FormEvent) {
    event.preventDefault();
    mark.mutate();
  }

  return (
    <section aria-labelledby="blocked-heading" className="space-y-2 text-sm">
      <h2 id="blocked-heading" className="font-semibold">
        Blocked
      </h2>
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      {blockedReason !== null ? (
        <div className="space-y-2">
          <BlockedMark reason={blockedReason} />
          {canSetBlocked && (
            <div>
              <Button variant="outline" disabled={remove.isPending} onClick={() => remove.mutate()}>
                Remove Blocked mark
              </Button>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-medium">Reason for Blocked</span>
            <Input required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <Button type="submit" disabled={mark.isPending}>
            Mark as Blocked
          </Button>
        </form>
      )}
    </section>
  );
}
