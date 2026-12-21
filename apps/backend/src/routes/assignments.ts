import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { AssignmentsController } from "../controllers";

export function createAssignmentsRouter(assignments: AssignmentsController) {
  const router = Router();

  router.post(apiContract.assignWorkItem.path, assignments.assign);
  router.post(apiContract.setTimeline.path, assignments.setTimeline);

  return router;
}
