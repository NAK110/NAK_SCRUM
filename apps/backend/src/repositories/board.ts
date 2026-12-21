import type { WorkItemStatus } from "@nak/shared";
import type { Tx } from "../db";
import type { SprintRecord } from "./sprints";
import type { PersonName } from "./work-items";

export type BoardCardRow = {
  number: number;
  title: string;
  status: WorkItemStatus;
  blockedReason: string | null;
  assignee: PersonName | null;
  dueDate: string | null;
  storyPoints: number | null;
};

export type BoardItemRow = BoardCardRow & { type: "story" | "bug"; tasks: BoardCardRow[] };

export type BoardRow = { sprint: SprintRecord; projectKey: string; items: BoardItemRow[] };

const toDay = (date: Date) => date.toISOString().slice(0, 10);

const assigneeSelect = { select: { id: true, name: true } };
const cardSelect = { number: true, title: true, status: true, blockedReason: true, dueDate: true, storyPoints: true, assignee: assigneeSelect };

type StoredCard = Omit<BoardCardRow, "dueDate"> & { dueDate: Date | null };

const toCard = (card: StoredCard): BoardCardRow => ({ ...card, dueDate: card.dueDate && toDay(card.dueDate) });

export const boardRepository = {
  async findActive(tx: Tx, projectId: number): Promise<BoardRow | null> {
    const sprint = await tx.sprint.findFirst({
      where: { projectId, state: "active" },
      include: {
        project: { select: { key: true } },
        workItems: {
          where: { archivedAt: null, type: { in: ["story", "bug"] } },
          orderBy: { backlogRank: "asc" },
          select: {
            ...cardSelect,
            type: true,
            tasks: { where: { archivedAt: null }, orderBy: { number: "asc" }, select: cardSelect },
          },
        },
      },
    });
    if (!sprint) return null;
    const { project, workItems, ...record } = sprint;
    return {
      sprint: { ...record, startDate: toDay(record.startDate), endDate: toDay(record.endDate) },
      projectKey: project.key,
      items: workItems.flatMap((item) =>
        item.type === "story" || item.type === "bug" ? [{ ...toCard(item), type: item.type, tasks: item.tasks.map(toCard) }] : [],
      ),
    };
  },

  async saveStatus(tx: Tx, id: number, status: WorkItemStatus): Promise<void> {
    await tx.workItem.update({ where: { id }, data: { status } });
  },
};
