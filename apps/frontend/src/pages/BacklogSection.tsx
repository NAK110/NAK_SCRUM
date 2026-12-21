import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type StoryContent } from "@nak/shared";
import { useState } from "react";
import { backlogQuery, callApi, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { StoryForm } from "@/pages/StoryForm";

export function BacklogSection({ projectId }: { projectId: number }) {
  const queryClient = useQueryClient();
  const { data: backlog } = useQuery(backlogQuery(projectId));
  const [error, setError] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);

  const create = useMutation({
    mutationFn: (content: StoryContent) => callApi(apiContract.createStory, { id: projectId, body: content }),
    onSuccess: async () => {
      setError(null);
      setFormVersion((version) => version + 1);
      await queryClient.invalidateQueries({ queryKey: backlogQuery(projectId).queryKey });
    },
    onError: (failure) =>
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Story could not be saved."),
  });

  if (!backlog) return null;

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Backlog</h2>
      {backlog.stories.length === 0 ? (
        <p className="text-sm">The Backlog has no Stories yet.</p>
      ) : (
        <ol className="divide-y rounded-md border">
          {backlog.stories.map((story) => (
            <li key={story.key} className="p-2 text-sm">
              <Link to="/work-items/$key" params={{ key: story.key }} className="underline">
                {story.key}
              </Link>{" "}
              {story.title}
            </li>
          ))}
        </ol>
      )}

      {backlog.canWrite && (
        <div className="space-y-3">
          <h3 className="font-medium">New Story</h3>
          {error && (
            <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              {error}
            </p>
          )}
          <StoryForm
            key={formVersion}
            submitLabel="Create Story"
            pending={create.isPending}
            onSubmit={(content) => create.mutate(content)}
          />
        </div>
      )}
    </section>
  );
}
