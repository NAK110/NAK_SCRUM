import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type HistoryEntry, type StoryContent } from "@nak/shared";
import { useState } from "react";
import { callApi, RefusalError, workItemQuery } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CommentsSection } from "@/pages/CommentsSection";
import { StoryForm } from "@/pages/StoryForm";

const changeLabels: Record<HistoryEntry["kind"], string> = {
  created: "Created the Story",
  title_changed: "Changed the title",
  description_changed: "Changed the description",
  acceptance_criteria_changed: "Changed the acceptance criteria",
};

function ShownValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span>None</span>;
  if (typeof value === "string") return <span className="whitespace-pre-wrap">{value || "(empty)"}</span>;
  if (Array.isArray(value)) {
    return value.length === 0 ? (
      <span>(none)</span>
    ) : (
      <ol className="list-decimal pl-4">
        {value.map((item, index) => (
          <li key={index}>{String(item)}</li>
        ))}
      </ol>
    );
  }
  const content = value as Partial<StoryContent>;
  return (
    <div className="space-y-1">
      <p>{content.title}</p>
      {content.description && <p className="whitespace-pre-wrap">{content.description}</p>}
      <ShownValue value={content.acceptanceCriteria} />
    </div>
  );
}

export function WorkItemPage({ workItemKey }: { workItemKey: string }) {
  const queryClient = useQueryClient();
  const { data: story, error: loadError } = useQuery({ ...workItemQuery(workItemKey), retry: false });
  const [error, setError] = useState<string | null>(null);
  const [refusedDraft, setRefusedDraft] = useState<StoryContent | null>(null);

  const save = useMutation({
    mutationFn: (content: StoryContent) =>
      callApi(apiContract.editStory, { id: workItemKey, body: { ...content, version: story!.version } }),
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

  const back = (
    <Link to="/" className="text-sm underline">
      Back to home
    </Link>
  );

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-6">
        {back}
        <p role="alert">
          {loadError instanceof RefusalError ? refusalMessage(loadError.refusal) : "The Work Item could not be loaded."}
        </p>
      </div>
    );
  }
  if (!story) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">
          {story.key} {story.title}
        </h1>
        {back}
      </header>

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      {story.canEdit ? (
        <StoryForm
          key={story.version}
          initial={story}
          submitLabel="Save changes"
          pending={save.isPending}
          onSubmit={(content) => save.mutate(content)}
        />
      ) : (
        <section className="space-y-3 text-sm">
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

      <CommentsSection workItemKey={workItemKey} />

      <section className="space-y-2">
        <h2 className="font-semibold">History</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>Change</TableHead>
              <TableHead>Old</TableHead>
              <TableHead>New</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...story.history].reverse().map((entry) => (
              <TableRow key={entry.id}>
                <TableCell>{new Date(entry.occurredAt).toLocaleString()}</TableCell>
                <TableCell>{entry.actor.name}</TableCell>
                <TableCell>{changeLabels[entry.kind]}</TableCell>
                <TableCell>
                  <ShownValue value={entry.oldValue} />
                </TableCell>
                <TableCell>
                  <ShownValue value={entry.newValue} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
