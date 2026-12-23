import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiContract, type WorkItem } from "@nak/shared";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { callApi } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";

export function ArchivedNotice() {
  return (
    <p className="flex items-center gap-2 rounded-md border bg-muted p-3 text-sm">
      <Badge variant="secondary">Archived</Badge>
      This item was archived. It stays here for reference and can't be changed.
    </p>
  );
}

export function ArchiveBar({ item }: { item: WorkItem }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const archive = useMutation({
    mutationFn: () => callApi(apiContract.archiveWorkItem, { id: item.key }),
    onSuccess: () => {
      setError(null);
      setConfirming(false);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["work-items"] }),
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
      ]);
    },
    onError: (failure) => {
      setConfirming(false);
      setError(failureMessage(failure, "The item could not be archived."));
    },
  });

  return (
    <>
      {item.canArchive &&
        (confirming ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 wrap-anywhere">
              Archive {item.key}? It leaves the Backlog and lists.
              {item.type === "story" && " Its Tasks are archived too."}
            </span>
            <Button variant="destructive" size="sm" disabled={archive.isPending} onClick={() => archive.mutate()}>
              Confirm archive
            </Button>
            <Button variant="outline" size="sm" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setConfirming(true)}>
            Archive {item.type[0]!.toUpperCase() + item.type.slice(1)}
          </Button>
        ))}

      {error && (
        <p role="alert" className="w-full rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}
    </>
  );
}
