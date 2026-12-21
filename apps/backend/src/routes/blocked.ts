import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { BlockedController } from "../controllers";

export function createBlockedRouter(blocked: BlockedController) {
  const router = Router();

  router.post(apiContract.markBlocked.path, blocked.mark);
  router.post(apiContract.removeBlocked.path, blocked.remove);

  return router;
}
