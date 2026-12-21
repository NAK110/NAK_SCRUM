import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { Controllers } from "../controllers";
import { createCommentsRouter } from "./comments";
import { createPeopleRouter } from "./people";
import { createProjectsRouter } from "./projects";
import { createStoriesRouter } from "./stories";

export function createApiRouter(controllers: Controllers) {
  const router = Router();

  router.get(apiContract.config.path, controllers.config.show);

  router.use(controllers.requireActor);

  router.get(apiContract.me.path, controllers.me.show);

  router.use(createPeopleRouter(controllers.people));
  router.use(createProjectsRouter(controllers.projects));
  router.use(createStoriesRouter(controllers.stories));
  router.use(createCommentsRouter(controllers.comments));

  return router;
}
