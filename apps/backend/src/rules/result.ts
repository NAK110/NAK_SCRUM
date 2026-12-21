import type { RefusalName } from "@nak/shared";

export type Result<T> = { ok: true; value: T } | { ok: false; refusal: RefusalName };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const refuse = (refusal: RefusalName): Result<never> => ({ ok: false, refusal });
