import type { MyWork } from "@nak/shared";
import type { Repositories } from "../repositories";
import type { Actor } from "./person";
import { ok, type Result } from "./result";

export type MyWorkServices = {
  showMyWork(actor: Actor, now: Date): Promise<Result<MyWork>>;
};

const phnomPenhOffsetMilliseconds = 7 * 60 * 60 * 1000;

// * Due dates are calendar dates in Phnom Penh time (UTC+7, no daylight saving), so "today" is the date there.
export const todayInPhnomPenh = (now: Date) => new Date(now.getTime() + phnomPenhOffsetMilliseconds).toISOString().slice(0, 10);

export function createMyWorkServices({ myWork, transaction }: Pick<Repositories, "myWork" | "transaction">): MyWorkServices {
  return {
    showMyWork: (actor, now) =>
      transaction(async (tx) => {
        const today = todayInPhnomPenh(now);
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
