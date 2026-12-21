import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type Bug, type CommentInput, type Story, type WorkItemStatus } from "@nak/shared";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { callApi, commentsQuery, RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { CommentEditor } from "@/pages/CommentEditor";

const statusLabels: Record<WorkItemStatus, string> = {
  to_do: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

const phnomPenhTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Phnom_Penh",
});

export function AcceptanceSection({ item }: { item: Story | Bug }) {
  const queryClient = useQueryClient();
  const [sendingBack, setSendingBack] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: comments } = useQuery({ ...commentsQuery(item.key), enabled: sendingBack });

  const refresh = (updated: Story | Bug) => {
    setError(null);
    setSendingBack(false);
    queryClient.setQueryData(workItemQuery(item.key).queryKey, updated);
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: commentsQuery(item.key).queryKey }),
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
    ]);
  };

  const onError = async (failure: unknown) => {
    setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The decision could not be saved.");
    await queryClient.invalidateQueries({ queryKey: workItemQuery(item.key).queryKey });
  };

  const accept = useMutation({
    mutationFn: () => callApi(apiContract.acceptWorkItem, { id: item.key }),
    onSuccess: (updated) => refresh(updated as Story | Bug),
    onError,
  });

  const sendBack = useMutation({
    mutationFn: (input: CommentInput) => callApi(apiContract.sendBackWorkItem, { id: item.key, body: input }),
    onSuccess: (updated) => refresh(updated as Story | Bug),
    onError,
  });

  return (
    <section aria-labelledby="acceptance-heading" className="space-y-3">
      <h2 id="acceptance-heading" className="font-semibold">
        Status
      </h2>
      <p className="text-sm">{statusLabels[item.status]}</p>

      {item.acceptance && (
        <p className="text-sm">
          Accepted by {item.acceptance.acceptedBy.name} on{" "}
          <time dateTime={item.acceptance.acceptedAt}>{phnomPenhTime.format(new Date(item.acceptance.acceptedAt))}</time> (Phnom Penh time).
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      {item.canAccept &&
        (sendingBack ? (
          <CommentEditor
            label="Reason for sending it back"
            submitLabel="Send back"
            mentionable={comments?.mentionable ?? []}
            pending={sendBack.isPending}
            onSubmit={(input) => sendBack.mutate(input)}
            onCancel={() => setSendingBack(false)}
          />
        ) : (
          <div className="flex gap-2">
            <Button disabled={accept.isPending} onClick={() => accept.mutate()}>
              Accept
            </Button>
            <Button variant="outline" onClick={() => setSendingBack(true)}>
              Send back
            </Button>
          </div>
        ))}
    </section>
  );
}
