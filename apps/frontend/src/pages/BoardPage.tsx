import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, WorkItemStatusSchema, type BoardCard, type WorkItemStatus } from "@nak/shared";
import { useState, type DragEvent, type MouseEvent } from "react";
import { Avatar } from "@/components/Avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { WorkItemDrawer } from "@/components/WorkItemDrawer";
import { boardQuery, callApi } from "@/lib/api";
import { pointsLabel, statusLabels, workItemTypeLabels } from "@/lib/labels";
import { failureMessage } from "@/lib/refusal-messages";
import { BlockedMark } from "@/pages/WorkMarks";

const typeTones: Record<BoardCard["type"], string> = {
  story: "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  bug: "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200",
  task: "bg-muted text-muted-foreground",
};

// * ADR 0002: every Project has these four Statuses and no others.
const statuses = WorkItemStatusSchema.options.map((status) => ({ status, label: statusLabels[status] }));

function WorkItemView({ item, onOpen, onMove, onDragStart }: { item: BoardCard; onOpen: (key: string) => void; onMove: (status: WorkItemStatus) => void; onDragStart: (item: BoardCard) => void }) {
  function openFromCard(event: MouseEvent) {
    if (!(event.target as HTMLElement).closest("a, select")) onOpen(item.key);
  }

  function openFromKey(event: MouseEvent) {
    // * A modified click still opens the full page in a new tab or window.
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onOpen(item.key);
  }

  return (
    <li
      draggable={item.canMove}
      onClick={openFromCard}
      onDragStart={(event: DragEvent) => {
        event.dataTransfer.setData("text/plain", item.key);
        onDragStart(item);
      }}
      className="cursor-pointer space-y-3 rounded-xl bg-card p-3 text-sm shadow-xs ring-1 ring-foreground/10 hover:ring-primary/40"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge className={typeTones[item.type]}>{workItemTypeLabels[item.type]}</Badge>
        <Link to="/work-items/$key" params={{ key: item.key }} onClick={openFromKey} className="text-xs text-muted-foreground hover:underline">
          {item.key}
        </Link>
        {item.storyKey && <span className="text-xs text-muted-foreground">in {item.storyKey}</span>}
      </div>
      <p className="font-medium text-pretty">{item.title}</p>
      {item.blockedReason !== null && <BlockedMark reason={item.blockedReason} />}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <Avatar name={item.assignee?.name ?? null} />
          {item.assignee ? item.assignee.name : "Not assigned"}
        </span>
        <span className="tabular-nums">{item.dueDate ? `Due ${item.dueDate}` : "No due date"}</span>
        {item.storyPoints !== null && <Badge variant="outline">{pointsLabel(item.storyPoints)}</Badge>}
      </div>
      {item.canMove && (
        <Select aria-label={`Move ${item.key}`} className="h-8 w-full text-xs" value={item.status} onChange={(event) => onMove(event.target.value as WorkItemStatus)}>
          {statuses.map((stage) => (
            <option key={stage.status} value={stage.status}>
              {stage.label}
            </option>
          ))}
        </Select>
      )}
    </li>
  );
}

export function BoardPage({ projectId }: { projectId: number }) {
  const queryClient = useQueryClient();
  const [assigneeId, setAssigneeId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dragged, setDragged] = useState<BoardCard | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const { data: board, error: loadError } = useQuery({ ...boardQuery(projectId, assigneeId), retry: false, placeholderData: keepPreviousData });

  const move = useMutation({
    mutationFn: ({ key, status }: { key: string; status: WorkItemStatus }) => callApi(apiContract.moveWorkItem, { id: key, body: { status } }),
    onSuccess: () => {
      setError(null);
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    },
    onError: (failure) => {
      setError(failureMessage(failure, "The Work Item could not be moved."));
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    },
  });

  const back = (
    <Link to="/projects/$projectId/backlog" params={{ projectId: String(projectId) }} className="text-sm underline">
      Back to the Project
    </Link>
  );

  if (loadError) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-6">
        {back}
        <p role="alert">{failureMessage(loadError, "The Board could not be loaded.")}</p>
      </div>
    );
  }
  if (!board) return null;

  return (
    <div className="space-y-4 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Board{board.sprint ? `: ${board.sprint.name}` : ""}</h1>
        {back}
      </header>

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      {!board.sprint ? (
        <p className="text-sm">This Project has no active Sprint. Start a Sprint to see its work here.</p>
      ) : (
        <>
          <p className="text-sm">
            Goal: {board.sprint.goal}. {board.sprint.startDate} to {board.sprint.endDate}.
          </p>
          <div role="group" aria-label="Filter by person" className="flex flex-wrap items-center gap-1">
            <Button variant="outline" aria-pressed={assigneeId === ""} onClick={() => setAssigneeId("")}>
              Everyone
            </Button>
            {board.people.map((person) => (
              <button
                key={person.id}
                type="button"
                title={person.name}
                aria-label={person.name}
                aria-pressed={assigneeId === String(person.id)}
                onClick={() => setAssigneeId(assigneeId === String(person.id) ? "" : String(person.id))}
                className="rounded-full p-0.5 ring-2 ring-transparent transition-transform duration-150 ease-out active:scale-[0.97] aria-pressed:ring-primary"
              >
                <Avatar name={person.name} className="size-8 text-xs" />
              </button>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {statuses.map((stage) => {
              const items = board.cards.filter((item) => item.status === stage.status);
              return (
                <section
                  key={stage.status}
                  aria-label={stage.label}
                  className="space-y-2 rounded-xl bg-muted p-2"
                  onDragOver={(event) => dragged && event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragged && dragged.status !== stage.status) move.mutate({ key: dragged.key, status: stage.status });
                    setDragged(null);
                  }}
                >
                  <h2 className="px-1 text-sm font-semibold">
                    {stage.label} <span className="font-normal text-muted-foreground">{items.length}</span>
                  </h2>
                  <ul aria-label={`${stage.label} Work Items`} className="min-h-12 space-y-2">
                    {items.map((item) => (
                      <WorkItemView
                        key={item.key}
                        item={item}
                        onOpen={setOpenKey}
                        onDragStart={setDragged}
                        onMove={(status) => status !== item.status && move.mutate({ key: item.key, status })}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
      <WorkItemDrawer workItemKey={openKey} onClose={() => setOpenKey(null)} />
    </div>
  );
}
