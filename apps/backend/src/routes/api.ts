import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { Controllers } from "../controllers";
import { createPeopleRouter } from "./people";

export function createApiRouter(controllers: Controllers) {
  const router = Router();

  router.get(apiContract.config.path, controllers.config.show);

  router.use(controllers.requireActor);

  router.get(apiContract.me.path, controllers.me.show);

  router.use(createPeopleRouter(controllers.people));

  return router;
}
