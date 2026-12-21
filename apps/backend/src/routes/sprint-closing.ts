import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { SprintClosingController } from "../controllers";

export function createSprintClosingRouter(sprintClosing: SprintClosingController) {
  const router = Router();

  router.post(apiContract.closeSprint.path, sprintClosing.close);

  return router;
}
