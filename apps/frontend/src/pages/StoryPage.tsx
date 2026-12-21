import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Story, type StoryContent, type TaskContent, type WorkItemStatus } from "@nak/shared";
import { useState } from "react";
import { backlogQuery, callApi, RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { AcceptanceSection } from "@/pages/AcceptanceSection";
import { AssignmentSection } from "@/pages/AssignmentSection";
import { BackToHome } from "@/pages/BackToHome";
import { BlockedSection } from "@/pages/BlockedSection";
import { CommentsSection } from "@/pages/CommentsSection";
import { HistorySection, ShownValue } from "@/pages/HistorySection";
import { StoryForm } from "@/pages/StoryForm";
import { StoryPointsSection } from "@/pages/StoryPointsSection";
import { TaskForm } from "@/pages/TaskForm";
import { SprintMark } from "@/pages/SprintMark";

const statusLabels: Record<WorkItemStatus, string> = {
  to_do: "To Do",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

function TasksSection({ story, workItemKey }: { story: Story; workItemKey: string }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);

  const create = useMutation({
    mutationFn: (content: TaskContent) => callApi(apiContract.createTask, { id: workItemKey, body: content }),
    onSuccess: async () => {
      setError(null);
      setFormVersion((version) => version + 1);
      await queryClient.invalidateQueries({ queryKey: workItemQuery(workItemKey).queryKey });
    },
    onError: async (failure) => {
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Task could not be saved.");
      await queryClient.invalidateQueries({ queryKey: workItemQuery(workItemKey).queryKey });
    },
  });

  return (
    <section aria-labelledby="tasks-heading" className="space-y-3">
      <h2 id="tasks-heading" className="font-semibold">
        Tasks
      </h2>
      {story.tasks.length === 0 ? (
        <p className="text-sm">This Story has no Tasks yet.</p>
      ) : (
        <ol className="divide-y rounded-md border">
          {story.tasks.map((task) => (
            <li key={task.key} className="flex justify-between p-2 text-sm">
              <span>
                <Link to="/work-items/$key" params={{ key: task.key }} className="underline">
                  {task.key}
                </Link>{" "}
                {task.title}
              </span>
              <span>
                {task.assignee ? task.assignee.name : "Not assigned"}, {task.timeline ? `${task.timeline.startDate} to ${task.timeline.dueDate}` : "no Timeline"},{" "}
                {statusLabels[task.status]}
              </span>
            </li>
          ))}
        </ol>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}
      {story.canAddTask ? (
        <TaskForm
          key={formVersion}
          submitLabel="Add Task"
          pending={create.isPending}
          onSubmit={(content) => create.mutate(content)}
        />
      ) : (
        (story.status === "in_review" || story.status === "done") && (
          <p className="text-sm">Tasks can't be added while a Story is In Review or Done.</p>
        )
      )}
    </section>
  );
}

export function StoryPage({ workItemKey, story }: { workItemKey: string; story: Story }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [refusedDraft, setRefusedDraft] = useState<StoryContent | null>(null);
  const { data: backlog } = useQuery({ ...backlogQuery(story.projectId), enabled: story.canEdit });

  const save = useMutation({
    mutationFn: (content: StoryContent) =>
      callApi(apiContract.editStory, { id: workItemKey, body: { ...content, version: story.version } }),
    onSuccess: (updated) => {
      setError(null);
      setRefusedDraft(null);
      queryClient.setQueryData(workItemQuery(workItemKey).queryKey, updated);
      return queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: async (failure, draft) => {
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Story could not be saved.");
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
          {story.key} {story.title}
        </h1>
        <BackToHome />
      </header>

      <SprintMark sprint={story.sprint} />

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      <AcceptanceSection item={story} />

      <StoryPointsSection
        workItemKey={workItemKey}
        storyPoints={story.storyPoints}
        missing={story.missing}
        canSet={story.canSetStoryPoints}
      />

      <AssignmentSection
        workItemKey={workItemKey}
        projectId={story.projectId}
        assignee={story.assignee}
        timeline={story.timeline}
        sprint={story.sprint}
        canAssign={story.canAssign}
      />

      <BlockedSection
        workItemKey={workItemKey}
        projectId={story.projectId}
        blockedReason={story.blockedReason}
        canSetBlocked={story.canSetBlocked}
      />

      {story.canEdit ? (
        backlog && (
          <StoryForm
            key={story.version}
            initial={{ ...story, epicKey: story.epic?.key ?? null }}
            epics={backlog.epics}
            submitLabel="Save changes"
            pending={save.isPending}
            onSubmit={(content) => save.mutate(content)}
          />
        )
      ) : (
        <section className="space-y-3 text-sm">
          <p>
            {story.epic ? (
              <>
                In Epic{" "}
                <Link to="/work-items/$key" params={{ key: story.epic.key }} className="underline">
                  {story.epic.key}
                </Link>{" "}
                {story.epic.title}
              </>
            ) : (
              "Not in an Epic"
            )}
          </p>
          <p className="whitespace-pre-wrap">{story.description}</p>
          <div>
            <h2 className="font-semibold">Acceptance criteria</h2>
            <ShownValue value={story.acceptanceCriteria} />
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

      <TasksSection story={story} workItemKey={workItemKey} />

      <CommentsSection workItemKey={workItemKey} />

      <HistorySection history={story.history} itemName="Story" />
    </div>
  );
}
