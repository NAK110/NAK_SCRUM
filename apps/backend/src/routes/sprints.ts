import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { SprintsController } from "../controllers";

export function createSprintsRouter(sprints: SprintsController) {
  const router = Router();

  router.get(apiContract.listSprints.path, sprints.list);
  router.post(apiContract.createSprint.path, sprints.create);
  router.post(apiContract.editSprint.path, sprints.edit);
  router.post(apiContract.addToSprint.path, sprints.addItem);
  router.post(apiContract.removeFromSprint.path, sprints.removeItem);
  router.post(apiContract.startSprint.path, sprints.start);
  router.get(apiContract.listOrphanedWork.path, sprints.orphanedWork);

  return router;
}
