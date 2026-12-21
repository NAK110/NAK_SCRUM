import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { EpicsController } from "../controllers";

export function createEpicsRouter(epics: EpicsController) {
  const router = Router();

  router.post(apiContract.createEpic.path, epics.create);
  router.post(apiContract.editEpic.path, epics.edit);

  return router;
}
