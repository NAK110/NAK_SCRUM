import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Task, type TaskContent } from "@nak/shared";
import { useState } from "react";
import { callApi, RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { AssignmentSection } from "@/pages/AssignmentSection";
import { BackToHome } from "@/pages/BackToHome";
import { BlockedSection } from "@/pages/BlockedSection";
import { CommentsSection } from "@/pages/CommentsSection";
import { HistorySection, ShownValue } from "@/pages/HistorySection";
import { TaskForm } from "@/pages/TaskForm";
import { SprintMark } from "@/pages/SprintMark";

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
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Task could not be saved.");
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
          {task.key} {task.title}
        </h1>
        <BackToHome />
      </header>

      <p className="text-sm">
        Task of{" "}
        <Link to="/work-items/$key" params={{ key: task.story.key }} className="underline">
          {task.story.key}
        </Link>{" "}
        {task.story.title}
      </p>

      <SprintMark sprint={task.sprint} />

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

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
    </div>
  );
}
