import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { apiContract, type BoardCard, type WorkItemStatus } from "@nak/shared";
import { useState, type DragEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { boardQuery, callApi, RefusalError } from "@/lib/api";
import { refusalMessage } from "@/lib/refusal-messages";
import { BlockedMark } from "@/pages/WorkMarks";

// * ADR 0002: every Project has these four columns and no others.
const columns: { status: WorkItemStatus; label: string }[] = [
  { status: "to_do", label: "To Do" },
  { status: "in_progress", label: "In Progress" },
  { status: "in_review", label: "In Review" },
  { status: "done", label: "Done" },
];

const typeLabels: Record<BoardCard["type"], string> = { story: "Story", bug: "Bug", task: "Task" };

function CardView({ card, onMove, onDragStart }: { card: BoardCard; onMove: (status: WorkItemStatus) => void; onDragStart: (card: BoardCard) => void }) {
  return (
    <li
      draggable={card.canMove}
      onDragStart={(event: DragEvent) => {
        event.dataTransfer.setData("text/plain", card.key);
        onDragStart(card);
      }}
      className="space-y-1 rounded-md border bg-background p-2 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{typeLabels[card.type]}</Badge>
        <Link to="/work-items/$key" params={{ key: card.key }} className="underline">
          {card.key}
        </Link>
        {card.storyKey && <span className="text-muted-foreground">in {card.storyKey}</span>}
      </div>
      <p>{card.title}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span>{card.assignee ? card.assignee.name : "Not assigned"}</span>
        <span>{card.dueDate ? `Due ${card.dueDate}` : "No due date"}</span>
        {card.storyPoints !== null && <Badge variant="outline">{card.storyPoints} points</Badge>}
      </div>
      {card.blockedReason !== null && <BlockedMark reason={card.blockedReason} />}
      {card.canMove && (
        <Select aria-label={`Move ${card.key}`} value={card.status} onChange={(event) => onMove(event.target.value as WorkItemStatus)}>
          {columns.map((column) => (
            <option key={column.status} value={column.status}>
              {column.label}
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
      setError(failure instanceof RefusalError ? refusalMessage(failure.refusal, failure.details) : "The card could not be moved.");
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
            {columns.map((column) => {
              const cards = board.cards.filter((card) => card.status === column.status);
              return (
                <section
                  key={column.status}
                  aria-label={column.label}
                  className="space-y-2 rounded-md bg-muted/40 p-2"
                  onDragOver={(event) => dragged && event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragged && dragged.status !== column.status) move.mutate({ key: dragged.key, status: column.status });
                    setDragged(null);
                  }}
                >
                  <h2 className="font-semibold">
                    {column.label} <span className="font-normal text-muted-foreground">{cards.length}</span>
                  </h2>
                  <ul aria-label={`${column.label} cards`} className="min-h-12 space-y-2">
                    {cards.map((card) => (
                      <CardView
                        key={card.key}
                        card={card}
                        onDragStart={setDragged}
                        onMove={(status) => status !== card.status && move.mutate({ key: card.key, status })}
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
