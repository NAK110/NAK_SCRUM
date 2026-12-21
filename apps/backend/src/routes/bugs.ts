import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { BugsController } from "../controllers";

export function createBugsRouter(bugs: BugsController) {
  const router = Router();

  router.post(apiContract.createBug.path, bugs.create);
  router.post(apiContract.editBug.path, bugs.edit);

  return router;
}
