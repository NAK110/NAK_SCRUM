import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { AcceptanceController } from "../controllers";

export function createAcceptanceRouter(acceptance: AcceptanceController) {
  const router = Router();

  router.get(apiContract.listAwaitingAcceptance.path, acceptance.list);
  router.post(apiContract.acceptWorkItem.path, acceptance.accept);
  router.post(apiContract.sendBackWorkItem.path, acceptance.sendBack);

  return router;
}
