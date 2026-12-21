import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiContract, type WorkItem } from "@nak/shared";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { callApi, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";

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
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The item could not be archived.");
    },
  });

  if (!item.archived && !item.canArchive) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-3 px-6 pt-6">
      {item.archived && (
        <p className="flex items-center gap-2 rounded-md border bg-muted p-3 text-sm">
          <Badge variant="secondary">Archived</Badge>
          This item was archived. It stays here for reference and can't be changed.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      {item.canArchive &&
        (confirming ? (
          <div className="flex items-center gap-2 text-sm">
            <span>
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
          <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
            Archive {item.type === "bug" ? "Bug" : item.type[0]!.toUpperCase() + item.type.slice(1)}
          </Button>
        ))}
    </div>
  );
}
