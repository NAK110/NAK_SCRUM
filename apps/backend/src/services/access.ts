import type { Repositories, Tx } from "../repositories";
import type { Actor } from "./person";
import { ok, refuse, type Result } from "./result";

export function createAdministratorAccess({ people, transaction }: Pick<Repositories, "people" | "transaction">) {
  async function isAdministrator(tx: Tx, actor: Actor): Promise<boolean> {
    const row = await people.findById(tx, actor.id);
    return Boolean(row && !row.deactivatedAt && row.isAdministrator);
  }

  async function requireAdministrator(tx: Tx, actor: Actor): Promise<Result<null>> {
    return (await isAdministrator(tx, actor)) ? ok(null) : refuse("NotAdministrator");
  }

  async function asAdministrator<T>(actor: Actor, action: (tx: Tx) => Promise<Result<T>>): Promise<Result<T>> {
    return transaction(async (tx) => {
      const permitted = await requireAdministrator(tx, actor);
      return permitted.ok ? action(tx) : permitted;
    });
  }

  return { isAdministrator, asAdministrator };
}
