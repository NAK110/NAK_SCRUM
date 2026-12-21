import type { RefusalDetails, RefusalName } from "@nak/shared";

export type Result<T> = { ok: true; value: T } | { ok: false; refusal: RefusalName; details?: RefusalDetails };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const refuse = (refusal: RefusalName, details?: RefusalDetails): Result<never> =>
  details ? { ok: false, refusal, details } : { ok: false, refusal };
