import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, type BugContent, type EpicContent, type StoryContent } from "@nak/shared";
import { useState } from "react";
import { Select } from "@/components/ui/select";
import { backlogQuery, callApi } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { BugForm } from "@/pages/BugForm";
import { EpicForm } from "@/pages/EpicForm";
import { StoryForm } from "@/pages/StoryForm";

type NewItemType = "story" | "epic" | "bug";

const typeLabels: Record<NewItemType, string> = { story: "Story", epic: "Epic", bug: "Bug" };

export function NewWorkItem({ projectId, onCreated }: { projectId: number; onCreated?: (key: string) => void }) {
  const queryClient = useQueryClient();
  const { data: backlog } = useQuery(backlogQuery(projectId));
  const [error, setError] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const [chosenType, setChosenType] = useState<NewItemType>("story");

  const created = {
    onSuccess: async (item: { key: string }) => {
      setError(null);
      setFormVersion((version) => version + 1);
      onCreated?.(item.key);
      await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "backlog"] });
    },
    onError: (failure: Error) =>
      setError(failureMessage(failure, "The Work Item could not be saved.")),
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
  if (!type) return null;

  return (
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
  );
}
