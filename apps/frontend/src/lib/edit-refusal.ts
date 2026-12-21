import type { QueryClient } from "@tanstack/react-query";
import { RefusalError, workItemQuery } from "@/lib/api";

// * When someone else saved first, the form keeps what the person typed and the page loads their version, so the person can compare and make the change again.
export async function keepDraftWhenOutdated(failure: unknown, queryClient: QueryClient, workItemKey: string, keepDraft: () => void) {
  if (!(failure instanceof RefusalError && failure.refusal === "OutdatedVersion")) return;
  keepDraft();
  await queryClient.invalidateQueries({ queryKey: workItemQuery(workItemKey).queryKey });
}
