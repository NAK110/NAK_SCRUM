import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { BacklogController } from "../controllers";

export function createBacklogRouter(backlog: BacklogController) {
  const router = Router();

  router.post(apiContract.setStoryPoints.path, backlog.setStoryPoints);
  router.post(apiContract.rankBacklogItem.path, backlog.rank);

  return router;
}
