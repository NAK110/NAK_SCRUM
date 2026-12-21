import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { MyWorkController } from "../controllers";

export function createMyWorkRouter(myWork: MyWorkController) {
  const router = Router();

  router.get(apiContract.showMyWork.path, myWork.show);

  return router;
}
