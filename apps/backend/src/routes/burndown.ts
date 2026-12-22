import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { BurndownController } from "../controllers";

export function createBurndownRouter(burndown: BurndownController) {
  const router = Router();

  router.get(apiContract.showBurndown.path, burndown.show);

  return router;
}
