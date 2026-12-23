import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, pointerWithin, rectIntersection, useDroppable, useSensor, useSensors, type CollisionDetection, type KeyboardCoordinateGetter } from "@dnd-kit/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiContract, WorkItemStatusSchema, type Board, type BoardCard, type Project, type WorkItemStatus } from "@nak/shared";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/Avatar";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { WorkItemDrawer } from "@/components/WorkItemDrawer";
import { boardQuery, callApi } from "@/lib/api";
import { statusLabels } from "@/lib/labels";
import { failureMessage } from "@/lib/refusal-messages";
import { statusTones } from "@/lib/status-tones";
import { cn } from "@/lib/utils";
import { BoardEntry, LiftedEntry } from "@/pages/BoardEntry";
import { SprintPanel } from "@/pages/SprintPanel";

// * ADR 0002: every Project has these four Statuses and no others.
const statuses = WorkItemStatusSchema.options;

// * Mirrors the move rules in the backend's board service, so only moves it will take are offered. The backend still decides.
function allowedMoves(card: BoardCard, cards: BoardCard[]): WorkItemStatus[] {
  if (!card.canMove) return [];
  const others = statuses.filter((status) => status !== card.status);
  if (card.type === "task") {
    const story = cards.find((each) => each.key === card.storyKey);
    return story && (story.status === "in_review" || story.status === "done") ? [] : others;
  }
  if (card.status === "in_review" || card.status === "done") return [];
  return others.filter((status) => status !== "done");
}

// * The pointer decides where it can. A keyboard drag has no pointer, so it falls back to overlap.
const collide: CollisionDetection = (args) => {
  const under = pointerWithin(args);
  return under.length > 0 ? under : rectIntersection(args);
};

// * Left and right jump a whole Status, instead of the sensor's default 25 pixels a press.
const jumpStatus: KeyboardCoordinateGetter = (event, { currentCoordinates, context }) => {
  if (event.code !== "ArrowLeft" && event.code !== "ArrowRight") return;
  event.preventDefault();
  const from = context.collisionRect;
  if (!from) return;
  const lefts = [...context.droppableRects.values()].map((rect) => rect.left).sort((a, b) => a - b);
  const next = event.code === "ArrowRight" ? lefts.find((left) => left > from.left + 20) : lefts.findLast((left) => left < from.left - 20);
  return next === undefined ? currentCoordinates : { x: currentCoordinates.x + next - from.left, y: currentCoordinates.y };
};

function StatusArea({ status, count, dragging, refused, children }: { status: WorkItemStatus; count: number; dragging: boolean; refused: boolean; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const tone = statusTones[status];
  return (
    <section
      ref={setNodeRef}
      aria-label={statusLabels[status]}
      className={cn("space-y-2 rounded-xl p-2 ring-2 ring-transparent transition-[opacity,background-color] duration-150 ease-out ring-inset", tone.column, dragging && !refused && "ring-foreground/15", isOver && !refused && tone.target, refused && "opacity-40")}
    >
      <h2 className={cn("flex items-center gap-2 px-1 text-sm font-semibold", tone.title)}>
        <span aria-hidden="true" className={cn("size-2 rounded-full", tone.dot)} />
        {statusLabels[status]} <span className="rounded-full bg-card px-1.5 text-xs font-medium tabular-nums">{count}</span>
      </h2>
      <ul aria-label={`${statusLabels[status]} Work Items`} className="min-h-24 space-y-2">
        {children}
      </ul>
    </section>
  );
}

export function BoardPage({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  const [personId, setPersonId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draggedKey, setDraggedKey] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const query = boardQuery(project.id);
  const { data: board, error: loadError } = useQuery({ ...query, retry: false });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["projects", project.id] });
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: jumpStatus }),
  );

  const move = useMutation({
    mutationFn: ({ key, status }: { key: string; status: WorkItemStatus }) => callApi(apiContract.moveWorkItem, { id: key, body: { status } }),
    onSuccess: () => setError(null),
    onError: (failure) => setError(failureMessage(failure, "The Work Item could not be moved.")),
    onSettled: refresh,
  });

  if (loadError) {
    return (
      <div className="space-y-4 p-6">
        <PageHeader project={project} title="Board" />
        <p role="alert">{failureMessage(loadError, "The Board could not be loaded.")}</p>
      </div>
    );
  }
  if (!board) return null;

  const { sprint, people, cards } = board;
  const shown = personId === null ? cards : cards.filter((card) => card.assignee?.id === personId);
  const dragged = cards.find((card) => card.key === draggedKey);
  const draggedMoves = dragged ? allowedMoves(dragged, cards) : [];
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function moveCard(card: BoardCard, status: WorkItemStatus) {
    setError(null);
    // * The card moves at once, so a dropped card does not jump back while the server answers. The refetch puts it back if the move is refused.
    if (allowedMoves(card, cards).includes(status)) {
      void queryClient.cancelQueries({ queryKey: query.queryKey });
      queryClient.setQueryData<Board>(query.queryKey, (current) => current && { ...current, cards: current.cards.map((each) => (each.key === card.key ? { ...each, status } : each)) });
    }
    move.mutate({ key: card.key, status });
  }

  return (
    <div className="space-y-4 p-6">
      <PageHeader project={project} title="Board">
        {sprint && (
          <>
            <SprintPanel sprint={sprint} cards={cards} />
            <div role="group" aria-label="Filter by person" className="flex flex-wrap items-center gap-1">
              <Button variant="outline" aria-pressed={personId === null} onClick={() => setPersonId(null)} className="bg-card aria-pressed:border-primary aria-pressed:text-primary">
                Everyone
              </Button>
              {people.map((person) => (
                <Button
                  key={person.id}
                  variant="ghost"
                  size="icon-lg"
                  title={person.name}
                  aria-label={person.name}
                  aria-pressed={personId === person.id}
                  onClick={() => setPersonId(personId === person.id ? null : person.id)}
                  className="rounded-full ring-2 ring-transparent aria-pressed:ring-primary"
                >
                  <Avatar name={person.name} className="size-8 text-xs" />
                </Button>
              ))}
            </div>
          </>
        )}
      </PageHeader>

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      {!sprint ? (
        <p className="text-sm">This Project has no active Sprint. Start a Sprint to see its work here.</p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={collide}
          onDragStart={({ active }) => {
            setError(null);
            setDraggedKey(String(active.id));
          }}
          onDragCancel={() => setDraggedKey(null)}
          onDragEnd={({ over }) => {
            setDraggedKey(null);
            const status = over?.id as WorkItemStatus | undefined;
            if (dragged && status && status !== dragged.status) moveCard(dragged, status);
          }}
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {statuses.map((status) => {
              const here = shown.filter((card) => card.status === status);
              return (
                <StatusArea key={status} status={status} count={here.length} dragging={dragged !== undefined} refused={dragged !== undefined && dragged.status !== status && !draggedMoves.includes(status)}>
                  {here.map((card) => (
                    <BoardEntry
                      key={card.key}
                      card={card}
                      moves={allowedMoves(card, cards)}
                      canAccept={project.myRole === "product_owner" && card.type !== "task" && card.status === "in_review"}
                      onMove={(next) => moveCard(card, next)}
                      onOpen={setOpenKey}
                    />
                  ))}
                </StatusArea>
              );
            })}
          </div>
          <DragOverlay dropAnimation={still ? null : { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }}>{dragged && <LiftedEntry card={dragged} />}</DragOverlay>
        </DndContext>
      )}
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
