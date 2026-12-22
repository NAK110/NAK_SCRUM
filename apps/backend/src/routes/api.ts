import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { Controllers } from "../controllers";
import { createAcceptanceRouter } from "./acceptance";
import { createAssignmentsRouter } from "./assignments";
import { createBacklogRouter } from "./backlog";
import { createArchiveRouter } from "./archive";
import { createBlockedRouter } from "./blocked";
import { createBoardRouter } from "./board";
import { createBugsRouter } from "./bugs";
import { createBurndownRouter } from "./burndown";
import { createCommentsRouter } from "./comments";
import { createEpicsRouter } from "./epics";
import { createMyWorkRouter } from "./my-work";
import { createNotificationsRouter } from "./notifications";
import { createPeopleRouter } from "./people";
import { createProjectsRouter } from "./projects";
import { createRetrospectivesRouter } from "./retrospectives";
import { createSprintClosingRouter } from "./sprint-closing";
import { createSprintsRouter } from "./sprints";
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
  router.use(createEpicsRouter(controllers.epics));
  router.use(createBugsRouter(controllers.bugs));
  router.use(createBacklogRouter(controllers.backlog));
  router.use(createArchiveRouter(controllers.archive));
  router.use(createSprintsRouter(controllers.sprints));
  router.use(createAssignmentsRouter(controllers.assignments));
  router.use(createBoardRouter(controllers.board));
  router.use(createAcceptanceRouter(controllers.acceptance));
  router.use(createSprintClosingRouter(controllers.sprintClosing));
  router.use(createBurndownRouter(controllers.burndown));
  router.use(createBlockedRouter(controllers.blocked));
  router.use(createMyWorkRouter(controllers.myWork));
  router.use(createNotificationsRouter(controllers.notifications));
  router.use(createRetrospectivesRouter(controllers.retrospectives));

  return router;
}
