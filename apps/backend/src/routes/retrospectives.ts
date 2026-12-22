import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { RetrospectivesController } from "../controllers";

export function createRetrospectivesRouter(retrospectives: RetrospectivesController) {
  const router = Router();

  router.get(apiContract.showRetrospective.path, retrospectives.show);
  router.post(apiContract.addRetrospectiveEntry.path, retrospectives.add);
  router.post(apiContract.editRetrospectiveEntry.path, retrospectives.edit);
  router.post(apiContract.deleteRetrospectiveEntry.path, retrospectives.delete);

  return router;
}
