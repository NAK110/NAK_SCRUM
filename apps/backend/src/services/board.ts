import type { Board, BoardCard, MembershipRole, WorkItemStatus } from "@nak/shared";
import type { BoardCardRow, Repositories, WorkItemRow } from "../repositories";
import { createAdministratorAccess } from "./access";
import { sprintOf } from "./assignments";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { createNotifier, holderOf } from "./notifier";
import { createWorkItemAccess } from "./work-item-access";
import { isScrumMaster, keyOf, roleIn } from "./work-item-views";

export type BoardServices = {
  showBoard(actor: Actor, projectId: number, filter: { assigneeId?: number }): Promise<Result<Board>>;
  moveWorkItem(actor: Actor, key: string, status: WorkItemStatus, now: Date): Promise<Result<BoardCard>>;
};

// * ADR 0001 and the Board rule: the Scrum Master moves any card, and a Team Member moves only the cards assigned to them.
export const canMoveCard = (role: MembershipRole | undefined, actor: Actor, assignee: { id: number } | null) =>
  isScrumMaster(role) || (role === "team_member" && assignee?.id === actor.id);

// * A Task counts as open until it is Done. An Archived Task doesn't count, because it is out of use.
export const openTasksOf = (row: Pick<WorkItemRow, "tasks"> & { project: { key: string } }) =>
  row.tasks
    .filter((task) => !task.archivedAt && task.status !== "done")
    .map((task) => ({ key: `${row.project.key}-${task.number}`, title: task.title }));

function cardOfRow(row: WorkItemRow, role: MembershipRole | undefined, actor: Actor): BoardCard {
  return {
    key: keyOf(row),
    title: row.title,
    type: row.type as BoardCard["type"],
    status: row.status,
    assignee: row.assignee,
    dueDate: row.timeline?.dueDate ?? null,
    storyPoints: row.storyPoints,
    storyKey: row.story && `${row.project.key}-${row.story.number}`,
    blockedReason: row.blockedReason,
    canMove: canMoveCard(role, actor, row.assignee),
  };
}

export function createBoardServices(repositories: Repositories): BoardServices {
  const { projects, board, workItems, transaction } = repositories;
  const { isAdministrator } = createAdministratorAccess(repositories);
  const { findByKey } = createWorkItemAccess(repositories);
  const { notify } = createNotifier(repositories);

  return {
    showBoard: (actor, projectId, filter) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const role = roleIn(project, actor);
        if (!role && !(await isAdministrator(tx, actor))) return refuse("NotProjectMember");

        const active = await board.findActive(tx, projectId);
        if (!active) return ok({ sprint: null, people: [], cards: [] });

        const projectRef = { key: active.projectKey };
        const cardOf = (card: BoardCardRow, type: BoardCard["type"], storyKey: string | null): BoardCard => ({
          key: keyOf({ number: card.number, project: projectRef }),
          title: card.title,
          type,
          status: card.status,
          assignee: card.assignee,
          dueDate: card.dueDate,
          storyPoints: card.storyPoints,
          storyKey,
          blockedReason: card.blockedReason,
          canMove: canMoveCard(role, actor, card.assignee),
        });

        const cards = active.items.flatMap((item) => [
          cardOf(item, item.type, null),
          ...item.tasks.map((task) => cardOf(task, "task", keyOf({ number: item.number, project: projectRef }))),
        ]);
        const people = new Map(cards.flatMap((card) => (card.assignee ? [[card.assignee.id, card.assignee] as const] : [])));
        const shown = filter.assigneeId === undefined ? cards : cards.filter((card) => card.assignee?.id === filter.assigneeId);
        const { id, name, goal, startDate, endDate } = active.sprint;

        return ok({
          sprint: { id, name, goal, startDate, endDate },
          people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id),
          cards: shown,
        });
      }),

    moveWorkItem: (actor, key, status, now) =>
      transaction(async (tx) => {
        const found = await findByKey(tx, key);
        if (!found) return refuse("NotFound");
        const project = await projects.findRowById(tx, found.project.id);
        const role = roleIn(project, actor);
        if (!role) return refuse("NotProjectMember");

        // * The Project lock makes a move wait for creating a Task and for other moves. The row is read again once the lock is held, so every check below sees the Statuses and Tasks as they are now.
        await workItems.lockProject(tx, found.project.id);
        const row = await workItems.findById(tx, found.id);
        if (!row) return refuse("NotFound");

        const sprint = sprintOf(row);
        if (row.archivedAt) return refuse("ItemArchived");
        if (row.type === "epic" || sprint?.state !== "active") return refuse("ItemNotInActiveSprint");
        if (!canMoveCard(role, actor, row.assignee)) return refuse("NotAssigneeOrScrumMaster");
        if (row.status === status) return ok(cardOfRow(row, role, actor));

        if (row.type === "task") {
          const story = row.story && (await workItems.findById(tx, row.story.id));
          if (story && (story.status === "in_review" || story.status === "done")) return refuse("StoryClosedToTaskMoves");
        } else {
          if (status === "done") return refuse("AcceptanceRequired");
          if (row.status === "in_review" || row.status === "done") return refuse("StatusSetByAcceptance");
          const open = status === "in_review" ? openTasksOf(row) : [];
          if (open.length > 0) return refuse("StoryHasOpenTasks", { openTasks: open });
        }

        await board.saveStatus(tx, row.id, status);
        const during = { id: sprint.id, name: sprint.name };
        await workItems.addHistory(tx, [
          {
            workItemId: row.id,
            actorId: actor.id,
            kind: "status_changed",
            oldValue: { status: row.status, sprint: during },
            newValue: { status, sprint: during },
            occurredAt: now,
          },
        ]);
        const productOwnerId = holderOf(project!, "product_owner");
        if (status === "in_review" && row.type !== "task" && productOwnerId !== undefined) {
          await notify(tx, actor.id, [{ recipientId: productOwnerId, kind: "in_review", workItemId: row.id }], now);
        }
        const moved = await workItems.findById(tx, row.id);
        return moved ? ok(cardOfRow(moved, role, actor)) : refuse("NotFound");
      }),
  };
}
