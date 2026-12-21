import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type BugContent, type EpicContent, type StoryContent } from "@nak/shared";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { backlogQuery, callApi, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BugForm } from "@/pages/BugForm";
import { EpicForm } from "@/pages/EpicForm";
import { StoryForm } from "@/pages/StoryForm";

type NewItemType = "story" | "epic" | "bug";

const typeLabels: Record<NewItemType, string> = { story: "Story", epic: "Epic", bug: "Bug" };

export function BacklogSection({ projectId }: { projectId: number }) {
  const queryClient = useQueryClient();
  const { data: backlog } = useQuery(backlogQuery(projectId));
  const [error, setError] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const [chosenType, setChosenType] = useState<NewItemType>("story");

  const created = {
    onSuccess: async () => {
      setError(null);
      setFormVersion((version) => version + 1);
      await queryClient.invalidateQueries({ queryKey: backlogQuery(projectId).queryKey });
    },
    onError: (failure: Error) =>
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Work Item could not be saved."),
  };

  const createStory = useMutation({
    mutationFn: (content: StoryContent) => callApi(apiContract.createStory, { id: projectId, body: content }),
    ...created,
  });
  const createEpic = useMutation({
    mutationFn: (content: EpicContent) => callApi(apiContract.createEpic, { id: projectId, body: content }),
    ...created,
  });
  const createBug = useMutation({
    mutationFn: (content: BugContent) => callApi(apiContract.createBug, { id: projectId, body: content }),
    ...created,
  });

  if (!backlog) return null;

  const creatable: NewItemType[] = backlog.canWrite ? ["story", "epic", "bug"] : backlog.canReportBug ? ["bug"] : [];
  const type = creatable.includes(chosenType) ? chosenType : creatable[0];

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Backlog</h2>
      {backlog.items.length === 0 ? (
        <p className="text-sm">The Backlog has no Stories or Bugs yet.</p>
      ) : (
        <ol className="divide-y rounded-md border">
          {backlog.items.map((item) => (
            <li key={item.key} className="flex items-center gap-2 p-2 text-sm">
              <Badge variant="outline">{typeLabels[item.type]}</Badge>
              <Link to="/work-items/$key" params={{ key: item.key }} className="underline">
                {item.key}
              </Link>{" "}
              {item.title}
            </li>
          ))}
        </ol>
      )}

      <h2 className="font-semibold">Epics</h2>
      {backlog.epics.length === 0 ? (
        <p className="text-sm">The Project has no Epics yet.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {backlog.epics.map((epic) => (
            <li key={epic.key} className="p-2 text-sm">
              <Link to="/work-items/$key" params={{ key: epic.key }} className="underline">
                {epic.key}
              </Link>{" "}
              {epic.title}
            </li>
          ))}
        </ul>
      )}

      {type && (
        <div className="space-y-3">
          <h3 className="font-medium">New {typeLabels[type]}</h3>
          {creatable.length > 1 && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Type</span>
              <Select value={type} onChange={(event) => setChosenType(event.target.value as NewItemType)}>
                {creatable.map((option) => (
                  <option key={option} value={option}>
                    {typeLabels[option]}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {error && (
            <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              {error}
            </p>
          )}
          {type === "story" && (
            <StoryForm
              key={formVersion}
              epics={backlog.epics}
              submitLabel="Create Story"
              pending={createStory.isPending}
              onSubmit={(content) => createStory.mutate(content)}
            />
          )}
          {type === "epic" && (
            <EpicForm
              key={formVersion}
              submitLabel="Create Epic"
              pending={createEpic.isPending}
              onSubmit={(content) => createEpic.mutate(content)}
            />
          )}
          {type === "bug" && (
            <BugForm
              key={formVersion}
              canSetPriority={backlog.canWrite}
              submitLabel="Report Bug"
              pending={createBug.isPending}
              onSubmit={(content) => createBug.mutate(content)}
            />
          )}
        </div>
      )}
    </section>
  );
}
