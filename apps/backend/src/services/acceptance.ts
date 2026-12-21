import type { AwaitingAcceptance, CommentInput, WorkItem } from "@nak/shared";
import type { Repositories, Tx, WorkItemRow } from "../repositories";
import { canDecideAcceptance } from "./acceptance-rules";
import { createCommentWriter } from "./comments";
import { createNotifier } from "./notifier";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { createWorkItemAccess } from "./work-item-access";
import { roleIn } from "./work-item-views";

export type AcceptanceServices = {
  acceptWorkItem(actor: Actor, key: string, now: Date): Promise<Result<WorkItem>>;
  sendBackWorkItem(actor: Actor, key: string, comment: CommentInput, now: Date): Promise<Result<WorkItem>>;
  listAwaitingAcceptance(actor: Actor): Promise<Result<AwaitingAcceptance>>;
};

export function createAcceptanceServices(repositories: Repositories): AcceptanceServices {
  const { projects, workItems, board, awaitingAcceptance, transaction } = repositories;
  const { findByKey, reload } = createWorkItemAccess(repositories);
  const { writeComment } = createCommentWriter(repositories);
  const { notify } = createNotifier(repositories);

  // * One path for both decisions. It holds the Project lock, as the Board does, and reads the item again so every check sees the Status as it is now.
  async function decide(
    tx: Tx,
    actor: Actor,
    key: string,
    act: (row: WorkItemRow) => Promise<Result<{ to: "done" | "in_progress" }>>,
    now: Date,
  ): Promise<Result<WorkItem>> {
    const found = await findByKey(tx, key);
    if (!found) return refuse("NotFound");
    const project = await projects.findRowById(tx, found.project.id);
    const role = project ? roleIn(project, actor) : undefined;
    if (!role) return refuse("NotProjectMember");
    if (!canDecideAcceptance(role)) return refuse("NotProductOwner");

    await workItems.lockProject(tx, found.project.id);
    const row = await workItems.findById(tx, found.id);
    if (!row) return refuse("NotFound");

    if (row.type !== "story" && row.type !== "bug") return refuse("OnlyStoriesAndBugsAreAccepted");
    if (row.archivedAt) return refuse("ItemArchived");
    if (row.status === "done") return refuse("ItemDone");
    if (row.status !== "in_review") return refuse("ItemNotInReview");
    if (row.sprint?.state !== "active") return refuse("ItemNotInActiveSprint");

    const during = { id: row.sprint.id, name: row.sprint.name };
    const decided = await act(row);
    if (!decided.ok) return decided;

    await workItems.addHistory(tx, [
      {
        workItemId: row.id,
        actorId: actor.id,
        kind: "status_changed",
        oldValue: { status: row.status, sprint: during },
        newValue: { status: decided.value.to, sprint: during },
        occurredAt: now,
      },
    ]);
    if (row.assignee) {
      const kind = decided.value.to === "done" ? "accepted" : "sent_back";
      await notify(tx, actor.id, [{ recipientId: row.assignee.id, kind, workItemId: row.id }], now);
    }
    return reload<WorkItem>(tx, row.id, role, actor);
  }

  return {
    acceptWorkItem: (actor, key, now) =>
      transaction((tx) =>
        decide(
          tx,
          actor,
          key,
          async (row) => {
            await workItems.saveAcceptance(tx, row.id, actor.id, now);
            return ok({ to: "done" as const });
          },
          now,
        ),
      ),

    sendBackWorkItem: (actor, key, comment, now) =>
      transaction((tx) =>
        decide(
          tx,
          actor,
          key,
          async (row) => {
            // * The comment is checked and written before the Status changes, and a refusal returns before anything is written.
            const written = await writeComment(tx, actor, row, comment, now);
            if (!written.ok) return written;
            await board.saveStatus(tx, row.id, "in_progress");
            return ok({ to: "in_progress" as const });
          },
          now,
        ),
      ),

    listAwaitingAcceptance: (actor) =>
      transaction(async (tx) => {
        const rows = await awaitingAcceptance.listForProductOwner(tx, actor.id);
        return ok({ items: rows.map(({ number, ...row }) => ({ ...row, key: `${row.project.key}-${number}` })) });
      }),
  };
}
