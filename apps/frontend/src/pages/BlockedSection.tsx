import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiContract, type WorkItem } from "@nak/shared";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { callApi, workItemQuery } from "@/lib/api";
import { reportFailure } from "@/lib/refusal-messages";
import { cn } from "@/lib/utils";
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
  const failed = reportFailure(setError);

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
    <Card className={cn("px-4", blockedReason !== null && "bg-red-50 ring-red-200")}>
      <section aria-label="Blocked" className="space-y-2">
        {error && (
          <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
            {error}
          </p>
        )}
        {blockedReason !== null ? (
          <>
            <BlockedMark reason={blockedReason} />
            {canSetBlocked && (
              <div>
                <Button variant="outline" size="sm" className="bg-card" disabled={remove.isPending} onClick={() => remove.mutate()}>
                  Remove Blocked mark
                </Button>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={submit} className="flex flex-col items-start gap-2">
            <label className="flex w-full flex-col gap-1">
              <span className="font-medium">Reason for Blocked</span>
              <Input required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>
            <Button type="submit" variant="outline" disabled={mark.isPending}>
              Mark as Blocked
            </Button>
          </form>
        )}
      </section>
    </Card>
  );
}
