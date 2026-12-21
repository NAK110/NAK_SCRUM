import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiContract, type Bug, type BugContent } from "@nak/shared";
import { useState } from "react";
import { callApi, RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { AcceptanceSection } from "@/pages/AcceptanceSection";
import { AssignmentSection } from "@/pages/AssignmentSection";
import { BackToHome } from "@/pages/BackToHome";
import { BlockedSection } from "@/pages/BlockedSection";
import { BugForm, priorityLabels } from "@/pages/BugForm";
import { CommentsSection } from "@/pages/CommentsSection";
import { HistorySection, ShownValue } from "@/pages/HistorySection";
import { StoryPointsSection } from "@/pages/StoryPointsSection";
import { SprintMark } from "@/pages/SprintMark";

export function BugPage({ workItemKey, bug }: { workItemKey: string; bug: Bug }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [refusedDraft, setRefusedDraft] = useState<BugContent | null>(null);

  const save = useMutation({
    mutationFn: (content: BugContent) =>
      callApi(apiContract.editBug, { id: workItemKey, body: { ...content, version: bug.version } }),
    onSuccess: (updated) => {
      setError(null);
      setRefusedDraft(null);
      queryClient.setQueryData(workItemQuery(workItemKey).queryKey, updated);
      return queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: async (failure, draft) => {
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Bug could not be saved.");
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
          {bug.key} {bug.title}
        </h1>
        <BackToHome />
      </header>

      <SprintMark sprint={bug.sprint} />

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      <AcceptanceSection item={bug} />

      <StoryPointsSection
        workItemKey={workItemKey}
        storyPoints={bug.storyPoints}
        missing={bug.missing}
        canSet={bug.canSetStoryPoints}
      />

      <AssignmentSection
        workItemKey={workItemKey}
        projectId={bug.projectId}
        assignee={bug.assignee}
        timeline={bug.timeline}
        sprint={bug.sprint}
        canAssign={bug.canAssign}
      />

      <BlockedSection
        workItemKey={workItemKey}
        projectId={bug.projectId}
        blockedReason={bug.blockedReason}
        canSetBlocked={bug.canSetBlocked}
      />

      {bug.canEdit ? (
        <BugForm
          key={bug.version}
          initial={bug}
          canSetPriority={bug.canSetPriority}
          submitLabel="Save changes"
          pending={save.isPending}
          onSubmit={(content) => save.mutate(content)}
        />
      ) : (
        <section className="space-y-3 text-sm">
          <p>Priority: {bug.priority ? priorityLabels[bug.priority] : "Not set"}</p>
          <p className="whitespace-pre-wrap">{bug.description}</p>
          <div>
            <h2 className="font-semibold">Steps to reproduce</h2>
            <p className="whitespace-pre-wrap">{bug.stepsToReproduce}</p>
          </div>
        </section>
      )}

      {refusedDraft && (
        <section aria-labelledby="refused-draft" className="space-y-2 rounded-md border p-3 text-sm">
          <h2 id="refused-draft" className="font-semibold">
            Your changes that were not saved
          </h2>
          <ShownValue value={refusedDraft} />
        </section>
      )}

      <CommentsSection workItemKey={workItemKey} />

      <HistorySection history={bug.history} itemName="Bug" />
    </div>
  );
}
