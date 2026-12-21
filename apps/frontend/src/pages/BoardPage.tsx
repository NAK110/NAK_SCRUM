import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type BoardCard, type WorkItemStatus } from "@nak/shared";
import { useState, type DragEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { boardQuery, callApi, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BlockedMark } from "@/pages/WorkMarks";

// * ADR 0002: every Project has these four Statuses and no others.
const statuses: { status: WorkItemStatus; label: string }[] = [
  { status: "to_do", label: "To Do" },
  { status: "in_progress", label: "In Progress" },
  { status: "in_review", label: "In Review" },
  { status: "done", label: "Done" },
];

const typeLabels: Record<BoardCard["type"], string> = { story: "Story", bug: "Bug", task: "Task" };

function WorkItemView({ item, onMove, onDragStart }: { item: BoardCard; onMove: (status: WorkItemStatus) => void; onDragStart: (item: BoardCard) => void }) {
  return (
    <li
      draggable={item.canMove}
      onDragStart={(event: DragEvent) => {
        event.dataTransfer.setData("text/plain", item.key);
        onDragStart(item);
      }}
      className="space-y-1 rounded-md border bg-background p-2 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{typeLabels[item.type]}</Badge>
        <Link to="/work-items/$key" params={{ key: item.key }} className="underline">
          {item.key}
        </Link>
        {item.storyKey && <span className="text-muted-foreground">in {item.storyKey}</span>}
      </div>
      <p>{item.title}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span>{item.assignee ? item.assignee.name : "Not assigned"}</span>
        <span>{item.dueDate ? `Due ${item.dueDate}` : "No due date"}</span>
        {item.storyPoints !== null && <Badge variant="outline">{item.storyPoints} points</Badge>}
      </div>
      {item.blockedReason !== null && <BlockedMark reason={item.blockedReason} />}
      {item.canMove && (
        <Select aria-label={`Move ${item.key}`} value={item.status} onChange={(event) => onMove(event.target.value as WorkItemStatus)}>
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
  const { data: board, error: loadError } = useQuery({ ...boardQuery(projectId, assigneeId), retry: false });

  const move = useMutation({
    mutationFn: ({ key, status }: { key: string; status: WorkItemStatus }) => callApi(apiContract.moveWorkItem, { id: key, body: { status } }),
    onSuccess: () => {
      setError(null);
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    },
    onError: (failure) => {
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal, failure.details) : "The Work Item could not be moved.");
      return queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    },
  });

  const back = (
    <Link to="/projects/$projectId" params={{ projectId: String(projectId) }} className="text-sm underline">
      Back to the Project
    </Link>
  );

  if (loadError) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-6">
        {back}
        <p role="alert">{loadError instanceof RefusalError ? refusalMessage(loadError.refusal) : "The Board could not be loaded."}</p>
      </div>
    );
  }
  if (!board) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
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
          <label className="flex items-center gap-2 text-sm">
            <span className="font-medium">Filter by person</span>
            <Select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
              <option value="">Everyone</option>
              {board.people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
          </label>

          <div className="grid gap-4 md:grid-cols-4">
            {statuses.map((stage) => {
              const items = board.cards.filter((item) => item.status === stage.status);
              return (
                <section
                  key={stage.status}
                  aria-label={stage.label}
                  className="space-y-2 rounded-md bg-muted/40 p-2"
                  onDragOver={(event) => dragged && event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragged && dragged.status !== stage.status) move.mutate({ key: dragged.key, status: stage.status });
                    setDragged(null);
                  }}
                >
                  <h2 className="font-semibold">
                    {stage.label} <span className="font-normal text-muted-foreground">{items.length}</span>
                  </h2>
                  <ul aria-label={`${stage.label} Work Items`} className="min-h-12 space-y-2">
                    {items.map((item) => (
                      <WorkItemView
                        key={item.key}
                        item={item}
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
    </div>
  );
}
