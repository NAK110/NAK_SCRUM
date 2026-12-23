import { Link } from "@tanstack/react-router";
import { apiContract, type Epic, type EpicContent } from "@nak/shared";
import { TypeIcon } from "@/components/TypeIcon";
import { Card } from "@/components/ui/card";
import { callApi } from "@/lib/api";
import { useContentEdit } from "@/lib/use-content-edit";
import { ActivityTabs } from "@/pages/ActivityTabs";
import { EpicForm } from "@/pages/EpicForm";
import { WorkItemLayout } from "@/pages/WorkItemLayout";

export function EpicPage({ workItemKey, epic }: { workItemKey: string; epic: Epic }) {
  const edit = useContentEdit<EpicContent>({
    workItemKey,
    save: (content) => callApi(apiContract.editEpic, { id: workItemKey, body: { ...content, version: epic.version } }),
    failure: "The Epic could not be saved.",
    alsoRefresh: ["projects"],
  });

  return (
    <WorkItemLayout
      item={epic}
      edit={edit}
      reading={
        <section className="space-y-1">
          <h2 className="font-semibold">Description</h2>
          <p className="whitespace-pre-wrap">{epic.description || "No description yet."}</p>
        </section>
      }
      form={(cancel) => <EpicForm key={epic.version} initial={epic} submitLabel="Save changes" pending={edit.pending} onSubmit={edit.save} onCancel={cancel} />}
    >
      <section aria-labelledby="epic-stories-heading" className="space-y-2">
        <h2 id="epic-stories-heading" className="font-semibold">
          Stories in this Epic
        </h2>
        <p className="text-sm">Total Story Points: {epic.storyPoints}</p>
        <p className="text-sm">
          {epic.storiesDone} of {epic.stories.length} Stories are Done{epic.done && ". This Epic is Done"}.
        </p>
        <Card className="gap-0 py-0">
          {epic.stories.length === 0 ? (
            <p className="px-4 py-3">No Story is in this Epic yet.</p>
          ) : (
            <ul className="divide-y">
              {epic.stories.map((story) => (
                <li key={story.key} className="flex items-center gap-3 px-4 py-2.5">
                  <TypeIcon type="story" />
                  <span className="min-w-0">
                    <Link to="/work-items/$key" params={{ key: story.key }} className="mr-2 text-muted-foreground underline">
                      {story.key}
                    </Link>{" "}
                    {story.title}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <ActivityTabs workItemKey={workItemKey} history={epic.history} itemName="Epic" />
    </WorkItemLayout>
  );
}
