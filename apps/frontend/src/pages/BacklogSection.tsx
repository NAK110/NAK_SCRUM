import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Backlog, type BugContent, type EpicContent, type MissingPiece, type StoryContent } from "@nak/shared";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { backlogQuery, callApi, noBacklogFilter, RefusalError, sprintsQuery, type BacklogFilterChoice } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BugForm } from "@/pages/BugForm";
import { EpicForm } from "@/pages/EpicForm";
import { StoryForm } from "@/pages/StoryForm";

type NewItemType = "story" | "epic" | "bug";

const typeLabels: Record<NewItemType, string> = { story: "Story", epic: "Epic", bug: "Bug" };

const missingLabels: Record<MissingPiece, string> = {
  description: "a description",
  acceptance_criteria: "an acceptance criterion",
  steps_to_reproduce: "steps to reproduce",
  story_points: "Story Points",
};

type BacklogItem = Backlog["items"][number];

function ReadyMark({ item }: { item: BacklogItem }) {
  if (item.ready) return <Badge>Ready</Badge>;
  return (
    <span className="text-muted-foreground">
      <Badge variant="outline">Not Ready</Badge> Needs {item.missing.map((piece) => missingLabels[piece]).join(", ")}
    </span>
  );
}

export function BacklogSection({ projectId }: { projectId: number }) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<BacklogFilterChoice>(noBacklogFilter);
  const { data: backlog } = useQuery({ ...backlogQuery(projectId, filter), placeholderData: keepPreviousData });
  const { data: sprints } = useQuery(sprintsQuery(projectId));
  const [error, setError] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [rankError, setRankError] = useState<string | null>(null);
  const [draggedKey, setDraggedKey] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const [chosenType, setChosenType] = useState<NewItemType>("story");

  const created = {
    onSuccess: async () => {
      setError(null);
      setFormVersion((version) => version + 1);
      await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "backlog"] });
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

  const rank = useMutation({
    mutationFn: (move: { key: string; afterKey: string | null }) =>
      callApi(apiContract.rankBacklogItem, { id: move.key, body: { afterKey: move.afterKey } }),
    onSuccess: () => {
      setRankError(null);
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId, "backlog"] });
    },
    onError: async (failure) => {
      setRankError(failure instanceof RefusalError ? refusalMessage(failure.refusal) : "The Backlog could not be ranked.");
      await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "backlog"] });
    },
  });

  const plan = useMutation({
    mutationFn: (move: { key: string; sprintId: number }) =>
      callApi(apiContract.addToSprint, { id: move.sprintId, body: { key: move.key } }),
    onSuccess: () => {
      setPlanError(null);
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    },
    onError: (failure, move) =>
      setPlanError(
        `${move.key} did not move into the Sprint. ${failure instanceof RefusalError ? refusalMessage(failure.refusal, failure.details) : "Try again."}`,
      ),
  });

  if (!backlog) return null;

  const plannedSprints = sprints?.canPlan ? sprints.sprints.filter((sprint) => sprint.state === "planned") : [];

  const isFiltered = Object.values(filter).some((value) => value !== "");
  const canReorder = backlog.canRank && !isFiltered;
  const items = backlog.items;

  function dropOnto(key: string, targetIndex: number) {
    const from = items.findIndex((item) => item.key === key);
    if (from === -1 || from === targetIndex) return;
    const movingDown = from < targetIndex;
    const afterKey = movingDown ? items[targetIndex]!.key : (items[targetIndex - 1]?.key ?? null);
    rank.mutate({ key, afterKey });
  }

  const creatable: NewItemType[] = backlog.canWrite ? ["story", "epic", "bug"] : backlog.canReportBug ? ["bug"] : [];
  const type = creatable.includes(chosenType) ? chosenType : creatable[0];

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Backlog</h2>
      <div className="flex flex-wrap gap-3 text-sm">
        <label className="flex flex-col gap-1">
          <span className="font-medium">Show</span>
          <Select value={filter.type} onChange={(event) => setFilter({ ...filter, type: event.target.value })}>
            <option value="">Stories and Bugs</option>
            <option value="story">Stories</option>
            <option value="bug">Bugs</option>
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Within Epic</span>
          <Select value={filter.epic} onChange={(event) => setFilter({ ...filter, epic: event.target.value })}>
            <option value="">Any Epic</option>
            {backlog.epics.map((epic) => (
              <option key={epic.key} value={epic.key}>
                {epic.key} {epic.title}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Readiness</span>
          <Select value={filter.ready} onChange={(event) => setFilter({ ...filter, ready: event.target.value })}>
            <option value="">Ready and not Ready</option>
            <option value="true">Ready</option>
            <option value="false">Not Ready</option>
          </Select>
        </label>
      </div>
      {backlog.canRank && isFiltered && (
        <p className="text-sm">Clear the filters to change the order of the Backlog.</p>
      )}
      {rankError && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {rankError}
        </p>
      )}
      {planError && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {planError}
        </p>
      )}
      {items.length === 0 ? (
        <p className="text-sm">{isFiltered ? "No Story or Bug matches these filters." : "The Backlog has no Stories or Bugs yet."}</p>
      ) : (
        <ol aria-label="Backlog" className="divide-y rounded-md border">
          {items.map((item, index) => (
            <li
              key={item.key}
              draggable={canReorder}
              onDragStart={() => setDraggedKey(item.key)}
              onDragEnd={() => setDraggedKey(null)}
              onDragOver={(event) => canReorder && event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (canReorder && draggedKey) dropOnto(draggedKey, index);
                setDraggedKey(null);
              }}
              className="flex flex-wrap items-center gap-2 p-2 text-sm"
            >
              <Badge variant="outline">{typeLabels[item.type]}</Badge>
              <Link to="/work-items/$key" params={{ key: item.key }} className="underline">
                {item.key}
              </Link>
              <span className="grow">{item.title}</span>
              {item.epicKey && <span className="text-muted-foreground">{item.epicKey}</span>}
              <Badge variant="outline">{item.storyPoints === null ? "Not estimated" : `${item.storyPoints} points`}</Badge>
              <ReadyMark item={item} />
              {plannedSprints.length > 0 && (
                <Select
                  aria-label={`Move ${item.key} into a Sprint`}
                  value=""
                  disabled={plan.isPending}
                  onChange={(event) => plan.mutate({ key: item.key, sprintId: Number(event.target.value) })}
                >
                  <option value="" disabled>
                    Add to Sprint
                  </option>
                  {plannedSprints.map((sprint) => (
                    <option key={sprint.id} value={sprint.id}>
                      {sprint.name}
                    </option>
                  ))}
                </Select>
              )}
              {canReorder && (
                <span className="flex gap-1">
                  <Button
                    variant="outline"
                    size="xs"
                    aria-label={`Move ${item.key} up`}
                    disabled={index === 0 || rank.isPending}
                    onClick={() => rank.mutate({ key: item.key, afterKey: index >= 2 ? items[index - 2]!.key : null })}
                  >
                    Up
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    aria-label={`Move ${item.key} down`}
                    disabled={index === items.length - 1 || rank.isPending}
                    onClick={() => rank.mutate({ key: item.key, afterKey: items[index + 1]!.key })}
                  >
                    Down
                  </Button>
                </span>
              )}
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
