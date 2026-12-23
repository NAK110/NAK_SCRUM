import { useQuery } from "@tanstack/react-query";
import { workItemQuery } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { BugPage } from "@/pages/BugPage";
import { EpicPage } from "@/pages/EpicPage";
import { StoryPage } from "@/pages/StoryPage";
import { TaskPage } from "@/pages/TaskPage";

export function WorkItemPage({ workItemKey }: { workItemKey: string }) {
  const { data: item, error: loadError } = useQuery({ ...workItemQuery(workItemKey), retry: false });

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <p role="alert">
          {failureMessage(loadError, "The Work Item could not be loaded.")}
        </p>
      </div>
    );
  }
  if (!item) return null;

  // * Keyed, so that an open edit form or a half-written comment does not follow a link to another item.
  return (
    <div key={workItemKey}>
      {item.type === "story" && <StoryPage workItemKey={workItemKey} story={item} />}
      {item.type === "epic" && <EpicPage workItemKey={workItemKey} epic={item} />}
      {item.type === "bug" && <BugPage workItemKey={workItemKey} bug={item} />}
      {item.type === "task" && <TaskPage workItemKey={workItemKey} task={item} />}
    </div>
  );
}
