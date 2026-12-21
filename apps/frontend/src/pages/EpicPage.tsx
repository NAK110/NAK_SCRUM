import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Epic, type EpicContent } from "@nak/shared";
import { useState } from "react";
import { callApi, RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BackToHome } from "@/pages/BackToHome";
import { CommentsSection } from "@/pages/CommentsSection";
import { EpicForm } from "@/pages/EpicForm";
import { HistorySection, ShownValue } from "@/pages/HistorySection";

export function EpicPage({ workItemKey, epic }: { workItemKey: string; epic: Epic }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [refusedDraft, setRefusedDraft] = useState<EpicContent | null>(null);

  const save = useMutation({
    mutationFn: (content: EpicContent) =>
      callApi(apiContract.editEpic, { id: workItemKey, body: { ...content, version: epic.version } }),
    onSuccess: (updated) => {
      setError(null);
      setRefusedDraft(null);
      queryClient.setQueryData(workItemQuery(workItemKey).queryKey, updated);
      return queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: async (failure, draft) => {
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Epic could not be saved.");
      if (failure instanceof RefusalError && failure.refusal === "OutdatedVersion") {
        setRefusedDraft(draft);
        await queryClient.invalidateQueries({ queryKey: workItemQuery(workItemKey).queryKey });
      }
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">
          {epic.key} {epic.title}
        </h1>
        <BackToHome />
      </header>

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      {epic.canEdit ? (
        <EpicForm
          key={epic.version}
          initial={epic}
          submitLabel="Save changes"
          pending={save.isPending}
          onSubmit={(content) => save.mutate(content)}
        />
      ) : (
        <p className="whitespace-pre-wrap text-sm">{epic.description}</p>
      )}

      {refusedDraft && (
        <section aria-labelledby="refused-draft" className="space-y-2 rounded-md border p-3 text-sm">
          <h2 id="refused-draft" className="font-semibold">
            Your changes that were not saved
          </h2>
          <ShownValue value={refusedDraft} />
        </section>
      )}

      <section aria-labelledby="epic-stories-heading" className="space-y-2">
        <h2 id="epic-stories-heading" className="font-semibold">
          Stories in this Epic
        </h2>
        <p className="text-sm">Total Story Points: {epic.storyPoints}</p>
        <p className="text-sm">
          {epic.storiesDone} of {epic.stories.length} Stories are Done{epic.done && ". This Epic is Done"}.
        </p>
        {epic.stories.length === 0 ? (
          <p className="text-sm">No Story is in this Epic yet.</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {epic.stories.map((story) => (
              <li key={story.key} className="p-2 text-sm">
                <Link to="/work-items/$key" params={{ key: story.key }} className="underline">
                  {story.key}
                </Link>{" "}
                {story.title}
              </li>
            ))}
          </ul>
        )}
      </section>

      <CommentsSection workItemKey={workItemKey} />

      <HistorySection history={epic.history} itemName="Epic" />
    </div>
  );
}
