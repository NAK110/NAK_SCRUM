import { apiContract, type Task, type TaskContent } from "@nak/shared";
import { callApi, workItemQuery } from "@/lib/api";
import { useContentEdit } from "@/lib/use-content-edit";
import { ActivityTabs } from "@/pages/ActivityTabs";
import { DetailsColumn } from "@/pages/DetailsColumn";
import { TaskForm } from "@/pages/TaskForm";
import { WorkItemLayout } from "@/pages/WorkItemLayout";

export function TaskPage({ workItemKey, task }: { workItemKey: string; task: Task }) {
  const edit = useContentEdit<TaskContent>({
    workItemKey,
    save: (content) => callApi(apiContract.editTask, { id: workItemKey, body: { ...content, version: task.version } }),
    failure: "The Task could not be saved.",
    alsoRefresh: workItemQuery(task.story.key).queryKey,
  });

  return (
    <WorkItemLayout
      item={task}
      parent={task.story}
      edit={edit}
      reading={
        <section className="space-y-1">
          <h2 className="font-semibold">Description</h2>
          <p className="whitespace-pre-wrap">{task.description || "No description yet."}</p>
        </section>
      }
      form={(cancel) => <TaskForm key={task.version} initial={task} submitLabel="Save Task" pending={edit.pending} onSubmit={edit.save} onCancel={cancel} />}
      details={<DetailsColumn item={task} />}
    >
      <ActivityTabs workItemKey={workItemKey} history={task.history} itemName="Task" />
    </WorkItemLayout>
  );
}
