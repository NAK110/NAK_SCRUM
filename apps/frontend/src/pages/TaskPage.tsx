import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Task, type TaskContent } from "@nak/shared";
import { useState } from "react";
import { callApi, workItemQuery } from "@/lib/api";
import { keepDraftWhenOutdated } from "@/lib/edit-refusal";
import { failureMessage } from "@/lib/refusal-messages";
import { AssignmentSection } from "@/pages/AssignmentSection";
import { BlockedSection } from "@/pages/BlockedSection";
import { CommentsSection } from "@/pages/CommentsSection";
import { HistorySection, ShownValue } from "@/pages/HistorySection";
import { TaskForm } from "@/pages/TaskForm";
import { SprintMark } from "@/pages/SprintMark";
import { WorkItemLayout } from "@/pages/WorkItemLayout";

export function TaskPage({ workItemKey, task }: { workItemKey: string; task: Task }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [refusedDraft, setRefusedDraft] = useState<TaskContent | null>(null);

  const save = useMutation({
    mutationFn: (content: TaskContent) =>
      callApi(apiContract.editTask, { id: workItemKey, body: { ...content, version: task.version } }),
    onSuccess: (updated) => {
      setError(null);
      setRefusedDraft(null);
      queryClient.setQueryData(workItemQuery(workItemKey).queryKey, updated);
      return queryClient.invalidateQueries({ queryKey: workItemQuery(task.story.key).queryKey });
    },
    onError: async (failure, draft) => {
      setError(failureMessage(failure, "The Task could not be saved."));
      await keepDraftWhenOutdated(failure, queryClient, workItemKey, () => setRefusedDraft(draft));
    },
  });

  return (
    <WorkItemLayout
      heading={`${task.key} ${task.title}`}
      details={
        <>
          <SprintMark sprint={task.sprint} />
          <AssignmentSection
            workItemKey={workItemKey}
            projectId={task.projectId}
            assignee={task.assignee}
            timeline={task.timeline}
            sprint={task.sprint}
            canAssign={task.canAssign}
          />
          <BlockedSection
            workItemKey={workItemKey}
            projectId={task.projectId}
            blockedReason={task.blockedReason}
            canSetBlocked={task.canSetBlocked}
          />
        </>
      }
    >
      <p className="text-sm">
        Task of{" "}
        <Link to="/work-items/$key" params={{ key: task.story.key }} className="underline">
          {task.story.key}
        </Link>{" "}
        {task.story.title}
      </p>

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      {task.canEdit ? (
        <TaskForm
          key={task.version}
          initial={task}
          submitLabel="Save Task"
          pending={save.isPending}
          onSubmit={(content) => save.mutate(content)}
        />
      ) : (
        <p className="whitespace-pre-wrap text-sm">{task.description}</p>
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

      <HistorySection history={task.history} itemName="Task" />
    </WorkItemLayout>
  );
}
