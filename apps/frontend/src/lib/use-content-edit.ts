import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { WorkItem } from "@nak/shared";
import { useState } from "react";
import { workItemQuery } from "@/lib/api";
import { keepDraftWhenOutdated } from "@/lib/edit-refusal";
import { failureMessage } from "@/lib/refusal-messages";

type Options<Content> = {
  workItemKey: string;
  save: (content: Content) => Promise<unknown>;
  failure: string;
  alsoRefresh: QueryKey;
};

export function useContentEdit<Content>({ workItemKey, save, failure, alsoRefresh }: Options<Content>) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refusedDraft, setRefusedDraft] = useState<Content | null>(null);

  function close() {
    setEditing(false);
    setError(null);
    setRefusedDraft(null);
  }

  const mutation = useMutation({
    mutationFn: save,
    onSuccess: (updated) => {
      close();
      queryClient.setQueryData(workItemQuery(workItemKey).queryKey, updated as WorkItem);
      return queryClient.invalidateQueries({ queryKey: alsoRefresh });
    },
    onError: async (refusal, draft) => {
      setError(failureMessage(refusal, failure));
      await keepDraftWhenOutdated(refusal, queryClient, workItemKey, () => setRefusedDraft(draft));
    },
  });

  return { editing, open: () => setEditing(true), close, error, refusedDraft, save: mutation.mutate, pending: mutation.isPending };
}

export type ContentEdit = Omit<ReturnType<typeof useContentEdit<never>>, "save" | "refusedDraft"> & { refusedDraft: unknown };
