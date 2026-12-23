import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useSensor, useSensors, type CollisionDetection } from "@dnd-kit/core";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type Project } from "@nak/shared";
import { Search, X } from "lucide-react";
import { useState } from "react";
import { CreateWorkItem } from "@/components/CreateWorkItem";
import { PageHeader } from "@/components/PageHeader";
import { TypeIcon } from "@/components/TypeIcon";
import { WorkItemDrawer } from "@/components/WorkItemDrawer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { backlogQuery, callApi, noBacklogFilter, sprintsQuery, type BacklogFilterChoice } from "@/lib/api";
import { failureMessage } from "@/lib/refusal-messages";
import { cn } from "@/lib/utils";
import { BacklogList } from "@/pages/BacklogList";
import { type BacklogActions, type Group, type Row } from "@/pages/BacklogParts";
import { BacklogPlan } from "@/pages/BacklogPlan";

export type BacklogView = "list" | "plan";

type Dragged = { row: Row; group: Group };
type SprintMove = { key: string; from: number | null; to: number | null };

const views = [
  { view: "list", label: "List", search: {} },
  { view: "plan", label: "Plan", search: { view: "plan" } },
] as const;

const selectClass = "h-8 max-w-full rounded-lg bg-card";

// * A row sits inside its group, so the pointer is over both. The row wins, because it says where to rank.
const rowsFirst: CollisionDetection = (args) => pointerWithin(args).sort((a, b) => Number(String(b.id).startsWith("row:")) - Number(String(a.id).startsWith("row:")));

export function BacklogSection({ project, view }: { project: Project; view: BacklogView }) {
  const projectId = project.id;
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<BacklogFilterChoice>(noBacklogFilter);
  const { data: backlog } = useQuery({ ...backlogQuery(projectId, filter), placeholderData: keepPreviousData });
  const { data: sprints } = useQuery(sprintsQuery(projectId));
  const [error, setError] = useState<string | null>(null);
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
  );
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["projects", projectId] });

  const rank = useMutation({
    mutationFn: (move: { key: string; afterKey: string | null }) =>
      callApi(apiContract.rankBacklogItem, { id: move.key, body: { afterKey: move.afterKey } }),
    onSuccess: () => setError(null),
    onError: (failure) => setError(failureMessage(failure, "The Backlog could not be ranked.")),
    onSettled: refresh,
  });

  const move = useMutation({
    mutationFn: async ({ key, from, to }: SprintMove) => {
      if (from !== null) await callApi(apiContract.removeFromSprint, { id: from, body: { key } });
      if (to === null) return;
      try {
        await callApi(apiContract.addToSprint, { id: to, body: { key } });
      } catch (failure) {
        // ! The API has no single call between two Sprints, so a refused add leaves the item in the Backlog.
        const stranded = from === null ? "" : "It is now in the Backlog. ";
        throw new Error(`${key} did not move into the Sprint. ${stranded}${failureMessage(failure, "Try again.")}`);
      }
    },
    onSuccess: () => setError(null),
    onError: (failure, { key, to }) => setError(to === null ? failureMessage(failure, `${key} did not move to the Backlog.`) : failure.message),
    onSettled: refresh,
  });

  const addStory = useMutation({
    mutationFn: (title: string) => callApi(apiContract.createStory, { id: projectId, body: { title, description: "", acceptanceCriteria: [], epicKey: null } }),
    onSuccess: () => setError(null),
    onError: (failure) => setError(failureMessage(failure, "The Work Item could not be saved.")),
    onSettled: refresh,
  });

  if (!backlog) return null;

  const canPlan = sprints?.canPlan ?? false;
  const planned = sprints?.sprints.filter((sprint) => sprint.state === "planned") ?? [];
  const isFiltered = Object.values(filter).some((value) => value.trim() !== "");
  const canReorder = backlog.canRank && !isFiltered;
  const items = backlog.items;

  const groups: Group[] = [
    ...planned.map((sprint) => ({ sprint, rows: sprint.items.map((item): Row => ({ ...item, backlog: null })) })),
    { sprint: null, rows: items.map((item): Row => ({ ...item, backlog: item, assignee: null })) },
  ];

  function rankOnto(key: string, targetIndex: number) {
    const from = items.findIndex((item) => item.key === key);
    if (from === -1 || from === targetIndex) return;
    const afterKey = from < targetIndex ? items[targetIndex]!.key : (items[targetIndex - 1]?.key ?? null);
    rank.mutate({ key, afterKey });
  }

  function drop(group: Group, beforeIndex?: number) {
    if (!dragged) return;
    setDragged(null);
    const from = dragged.group.sprint?.id ?? null;
    const to = group.sprint?.id ?? null;
    if (from !== to) {
      if (canPlan && !move.isPending) move.mutate({ key: dragged.row.key, from, to });
    } else if (to === null && canReorder && beforeIndex !== undefined) {
      rankOnto(dragged.row.key, beforeIndex);
    }
  }

  const actions: BacklogActions = {
    isFiltered,
    projectId,
    epicTitles: new Map(backlog.epics.map((epic) => [epic.key, epic.title])),
    open: setOpenKey,
    menuFor: (row, group) => {
      const from = group.sprint?.id ?? null;
      const index = group.rows.findIndex((each) => each.key === row.key);
      const reorder =
        from === null && canReorder
          ? [
              { label: "Move up", disabled: index === 0 || rank.isPending, run: () => rank.mutate({ key: row.key, afterKey: items[index - 2]?.key ?? null }) },
              { label: "Move down", disabled: index === items.length - 1 || rank.isPending, run: () => rank.mutate({ key: row.key, afterKey: items[index + 1]!.key }) },
            ]
          : [];
      const moves = canPlan
        ? [
            ...planned.filter((sprint) => sprint.id !== from).map((sprint) => ({ label: `Move to ${sprint.name}`, disabled: move.isPending, run: () => move.mutate({ key: row.key, from, to: sprint.id }) })),
            ...(from === null ? [] : [{ label: "Move to Backlog", disabled: move.isPending, run: () => move.mutate({ key: row.key, from, to: null }) }]),
          ]
        : [];
      return [...reorder, ...moves];
    },
    canDrag: (group) => canPlan || (!group.sprint && canReorder),
  };

  return (
    <div className={cn("space-y-4 p-6", view === "plan" && "lg:flex lg:h-full lg:flex-col")}>
      <PageHeader
        project={project}
        title="Backlog"
        actions={
          <>
            <nav aria-label="View" className="flex gap-0.5 rounded-lg bg-muted p-0.5 text-sm">
              {views.map((option) => (
                <Link
                  key={option.view}
                  to="/projects/$projectId/backlog"
                  params={{ projectId: String(projectId) }}
                  search={option.search}
                  // * Without this, the router also marks List as current on the Plan view, because an empty search matches any search.
                  activeOptions={{ exact: true }}
                  replace
                  className="rounded-md px-3 py-1 font-medium text-muted-foreground transition-transform duration-150 ease-out active:scale-[0.97] aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-xs"
                >
                  {option.label}
                </Link>
              ))}
            </nav>
            {(backlog.canWrite || backlog.canReportBug) && <CreateWorkItem projects={[project]} label="Create Work Item" />}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative max-w-full">
            <Search aria-hidden="true" className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
            <Input type="search" aria-label="Search" placeholder="Title or key" className="w-56 max-w-full bg-card pl-8" value={filter.search} onChange={(event) => setFilter({ ...filter, search: event.target.value })} />
          </div>
          <Select aria-label="Show" className={selectClass} value={filter.type} onChange={(event) => setFilter({ ...filter, type: event.target.value })}>
            <option value="">Stories and Bugs</option>
            <option value="story">Stories</option>
            <option value="bug">Bugs</option>
          </Select>
          <Select aria-label="Within Epic" className={cn(selectClass, "w-44")} value={filter.epic} onChange={(event) => setFilter({ ...filter, epic: event.target.value })}>
            <option value="">Any Epic</option>
            {backlog.epics.map((epic) => (
              <option key={epic.key} value={epic.key}>
                {epic.key} {epic.title}
              </option>
            ))}
          </Select>
          <Select aria-label="Readiness" className={selectClass} value={filter.ready} onChange={(event) => setFilter({ ...filter, ready: event.target.value })}>
            <option value="">Ready and not Ready</option>
            <option value="true">Ready</option>
            <option value="false">Not Ready</option>
          </Select>
          {isFiltered && (
            <Button variant="ghost" onClick={() => setFilter(noBacklogFilter)}>
              <X /> Clear
            </Button>
          )}
        </div>
      </PageHeader>

      {backlog.canRank && isFiltered && <p className="text-sm">Clear the search and filters to change the order of the Backlog.</p>}
      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={rowsFirst}
        onDragStart={({ active }) => setDragged(active.data.current as Dragged)}
        onDragCancel={() => setDragged(null)}
        onDragEnd={({ over }) => {
          const target = over?.data.current as { group: Group; index?: number } | undefined;
          if (target) drop(target.group, target.index);
          else setDragged(null);
        }}
      >
        {view === "plan" ? (
          <BacklogPlan groups={groups} actions={actions} quickAdd={backlog.canWrite ? { pending: addStory.isPending, onAdd: addStory.mutateAsync } : null} />
        ) : (
          <BacklogList groups={groups} epics={backlog.epics} actions={actions} />
        )}
        <DragOverlay dropAnimation={null}>
          {dragged && (
            <Card size="sm" className="flex-row items-center gap-2 px-3 py-2 shadow-xl">
              <TypeIcon type={dragged.row.type} />
              <span className="shrink-0 text-muted-foreground tabular-nums">{dragged.row.key}</span>
              <span className="min-w-0 wrap-anywhere">{dragged.row.title}</span>
            </Card>
          )}
        </DragOverlay>
      </DndContext>

      <WorkItemDrawer
        workItemKey={openKey}
        onClose={() => {
          setOpenKey(null);
          void refresh();
        }}
      />
    </div>
  );
}
