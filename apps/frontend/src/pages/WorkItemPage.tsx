import { useQuery } from "@tanstack/react-query";
import { RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BackToHome } from "@/pages/BackToHome";
import { StoryPage } from "@/pages/StoryPage";
import { TaskPage } from "@/pages/TaskPage";

export function WorkItemPage({ workItemKey }: { workItemKey: string }) {
  const { data: item, error: loadError } = useQuery({ ...workItemQuery(workItemKey), retry: false });

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        <BackToHome />
        <p role="alert">
          {loadError instanceof RefusalError ? refusalMessage(loadError.refusal) : "The Work Item could not be loaded."}
        </p>
      </div>
    );
  }
  if (!item) return null;

  return item.type === "story" ? (
    <StoryPage workItemKey={workItemKey} story={item} />
  ) : (
    <TaskPage workItemKey={workItemKey} task={item} />
  );
}
