import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Story, type StoryContent, type TaskContent } from "@nak/shared";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { TypeIcon } from "@/components/TypeIcon";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { backlogQuery, callApi, workItemQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { statusLabels } from "@/lib/labels";
import { useContentEdit } from "@/lib/use-content-edit";
import { ActivityTabs } from "@/pages/ActivityTabs";
import { DetailsColumn, Property } from "@/pages/DetailsColumn";
import { StoryForm } from "@/pages/StoryForm";
import { TaskForm } from "@/pages/TaskForm";
import { WorkItemLayout } from "@/pages/WorkItemLayout";

function TasksSection({ story, workItemKey }: { story: Story; workItemKey: string }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const done = story.tasks.filter((task) => task.status === "done").length;

  const create = useMutation({
    mutationFn: (content: TaskContent) => callApi(apiContract.createTask, { id: workItemKey, body: content }),
    onSuccess: async () => {
      setError(null);
      setFormVersion((version) => version + 1);
      await queryClient.invalidateQueries({ queryKey: workItemQuery(workItemKey).queryKey });
    },
    onError: async (failure) => {
      setError(failureMessage(failure, "The Task could not be saved."));
      await queryClient.invalidateQueries({ queryKey: workItemQuery(workItemKey).queryKey });
    },
  });

  const closed = story.status === "in_review" || story.status === "done";

  return (
    <section aria-labelledby="tasks-heading" className="space-y-2">
      <h2 id="tasks-heading" className="font-semibold">
        Tasks{" "}
        {story.tasks.length > 0 && (
          <span className="font-normal text-muted-foreground">
            {done} of {story.tasks.length} done
          </span>
        )}
      </h2>
      <Card className="gap-0 py-0">
        {story.tasks.length === 0 ? (
          <p className="px-4 py-3">This Story has no Tasks yet.</p>
        ) : (
          <ol className="divide-y">
            {story.tasks.map((task) => (
              <li key={task.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <TypeIcon type="task" />
                <span className="min-w-40 flex-1">
                  <Link to="/work-items/$key" params={{ key: task.key }} className="mr-2 text-muted-foreground underline">
                    {task.key}
                  </Link>{" "}
                  {task.title}
                </span>
                <span className="flex min-w-0 items-center gap-1.5">
                  <Avatar name={task.assignee?.name ?? null} />
                  {task.assignee?.name ?? "Not assigned"}
                </span>
                <span className="text-muted-foreground">{task.timeline ? `${task.timeline.startDate} to ${task.timeline.dueDate}` : "no Timeline"}</span>
                <Badge variant="secondary">{statusLabels[task.status]}</Badge>
              </li>
            ))}
          </ol>
        )}

        {(story.canAddTask || closed || error) && (
          <div className="space-y-3 border-t bg-muted/50 p-4">
            {error && (
              <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">
                {error}
              </p>
            )}
            {story.canAddTask ? (
              <TaskForm key={formVersion} submitLabel="Add Task" pending={create.isPending} onSubmit={(content) => create.mutate(content)} />
            ) : (
              closed && <p>Tasks can't be added while a Story is In Review or Done.</p>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}

export function StoryPage({ workItemKey, story }: { workItemKey: string; story: Story }) {
  const { data: backlog } = useQuery({ ...backlogQuery(story.projectId), enabled: story.canEdit });
  const edit = useContentEdit<StoryContent>({
    workItemKey,
    save: (content) => callApi(apiContract.editStory, { id: workItemKey, body: { ...content, version: story.version } }),
    failure: "The Story could not be saved.",
    alsoRefresh: ["projects"],
  });

  return (
    <WorkItemLayout
      item={story}
      parent={story.epic}
      edit={edit}
      reading={
        <div className="space-y-4">
          <section className="space-y-1">
            <h2 className="font-semibold">Description</h2>
            <p className="whitespace-pre-wrap">{story.description || "No description yet."}</p>
          </section>
          <section className="space-y-1">
            <h2 className="font-semibold">Acceptance criteria</h2>
            {story.acceptanceCriteria.length === 0 ? (
              <p>No acceptance criteria yet.</p>
            ) : (
              <ul className="list-disc pl-5">
                {story.acceptanceCriteria.map((criterion, index) => (
                  <li key={index}>{criterion}</li>
                ))}
              </ul>
            )}
          </section>
        </div>
      }
      form={(cancel) =>
        backlog && (
          <StoryForm
            key={story.version}
            initial={{ ...story, epicKey: story.epic?.key ?? null }}
            epics={backlog.epics}
            submitLabel="Save changes"
            pending={edit.pending}
            onSubmit={edit.save}
            onCancel={cancel}
          />
        )
      }
      details={<DetailsColumn item={story}>{!story.epic && <Property label="Epic">Not in an Epic</Property>}</DetailsColumn>}
    >
      <TasksSection story={story} workItemKey={workItemKey} />
      <ActivityTabs workItemKey={workItemKey} history={story.history} itemName="Story" />
    </WorkItemLayout>
  );
}
