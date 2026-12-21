import type { Board, BoardCard, MembershipRole } from "@nak/shared";
import type { BoardCardRow, Repositories } from "../repositories";
import { createAdministratorAccess } from "./access";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { roleIn } from "./work-item-views";

export type BoardServices = {
  showBoard(actor: Actor, projectId: number, filter: { assigneeId?: number }): Promise<Result<Board>>;
};

// * ADR 0001 and the Board rule: the Scrum Master moves any card, and a Team Member moves only the cards assigned to them.
export const canMoveCard = (role: MembershipRole | undefined, actor: Actor, assignee: { id: number } | null) =>
  role === "scrum_master" || (role === "team_member" && assignee?.id === actor.id);

export function createBoardServices(repositories: Repositories): BoardServices {
  const { projects, board, transaction } = repositories;
  const { isAdministrator } = createAdministratorAccess(repositories);

  return {
    showBoard: (actor, projectId, filter) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const role = roleIn(project, actor);
        if (!role && !(await isAdministrator(tx, actor))) return refuse("NotProjectMember");

        const active = await board.findActive(tx, projectId);
        if (!active) return ok({ sprint: null, people: [], cards: [] });

        const keyOf = (card: BoardCardRow) => `${active.projectKey}-${card.number}`;
        const cardOf = (card: BoardCardRow, type: BoardCard["type"], storyKey: string | null): BoardCard => ({
          key: keyOf(card),
          title: card.title,
          type,
          status: card.status,
          assignee: card.assignee,
          dueDate: card.dueDate,
          storyPoints: card.storyPoints,
          storyKey,
          canMove: canMoveCard(role, actor, card.assignee),
        });

        const cards = active.items.flatMap((item) => [
          cardOf(item, item.type, null),
          ...item.tasks.map((task) => cardOf(task, "task", keyOf(item))),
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
  };
}
