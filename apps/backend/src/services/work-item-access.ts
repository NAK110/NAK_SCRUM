import type { MembershipRole, WorkItem } from "@nak/shared";
import type { Repositories, Tx, WorkItemRow } from "../repositories";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";
import { parseKey, toWorkItem } from "./work-item-views";

export function createWorkItemAccess({ workItems }: Pick<Repositories, "workItems">) {
  return {
    async findByKey(tx: Tx, key: string): Promise<WorkItemRow | null> {
      const parsed = parseKey(key);
      return parsed ? workItems.findByKey(tx, parsed.projectKey, parsed.number) : null;
    },

    async reload<T extends WorkItem>(tx: Tx, id: number, role: MembershipRole | undefined, actor: Actor): Promise<Result<T>> {
      const row = await workItems.findById(tx, id);
      // ? The caller names the type it just wrote, so the cast restates what the row already is.
      return row ? ok(toWorkItem(row, role, actor) as T) : refuse("NotFound");
    },
  };
}
