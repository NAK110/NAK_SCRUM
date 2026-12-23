import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type Bug, type CommentInput, type Story } from "@nak/shared";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { callApi, commentsQuery, workItemQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { CommentEditor } from "@/pages/CommentEditor";
import { Property } from "@/pages/DetailsColumn";
import { phnomPenhTime } from "@/lib/phnom-penh-time";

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
    setError(failureMessage(failure, "The decision could not be saved."));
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

  if (!item.acceptance && !item.canAccept && !error) return null;

  return (
    <Property label="Acceptance">
      <div className="space-y-2">
        {item.acceptance && (
          <p>
            Accepted by {item.acceptance.acceptedBy.name} on{" "}
            <time dateTime={item.acceptance.acceptedAt}>{phnomPenhTime.format(new Date(item.acceptance.acceptedAt))}</time> (Phnom Penh time).
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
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
            <div className="flex flex-wrap gap-2">
              <Button disabled={accept.isPending} onClick={() => accept.mutate()}>
                Accept
              </Button>
              <Button variant="outline" onClick={() => setSendingBack(true)}>
                Send back
              </Button>
            </div>
          ))}
      </div>
    </Property>
  );
}
