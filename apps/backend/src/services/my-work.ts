import type { MyWork } from "@nak/shared";
import type { Repositories } from "../repositories";
import type { Actor } from "./person";
import { ok, type Result } from "./result";
import { phnomPenhDay } from "./sprint-dates";

export type MyWorkServices = {
  showMyWork(actor: Actor, now: Date): Promise<Result<MyWork>>;
};

export function createMyWorkServices({ myWork, transaction }: Pick<Repositories, "myWork" | "transaction">): MyWorkServices {
  return {
    showMyWork: (actor, now) =>
      transaction(async (tx) => {
        const today = phnomPenhDay(now);
        const rows = await myWork.listOpenInActiveSprints(tx, actor.id);
        return ok({
          items: rows.map(({ number, project, ...row }) => ({
            ...row,
            key: `${project.key}-${number}`,
            project,
            overdue: row.dueDate !== null && row.dueDate < today,
          })),
        });
      }),
  };
}
