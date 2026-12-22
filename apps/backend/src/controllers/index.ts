import type { Auth } from "../auth";
import type { Config } from "../config";
import type { Services } from "../services";
import { requireActor } from "./actor";
import { createAcceptanceController } from "./acceptance";
import { createAssignmentsController } from "./assignments";
import { createBacklogController } from "./backlog";
import { createArchiveController } from "./archive";
import { createBlockedController } from "./blocked";
import { createBoardController } from "./board";
import { createBugsController } from "./bugs";
import { createBurndownController } from "./burndown";
import { createCommentsController } from "./comments";
import { createConfigController } from "./config";
import { createEpicsController } from "./epics";
import { meController } from "./me";
import { createMyWorkController } from "./my-work";
import { createNotificationsController } from "./notifications";
import { createPeopleController } from "./people";
import { createProjectsController } from "./projects";
import { createRetrospectivesController } from "./retrospectives";
import { createSprintClosingController } from "./sprint-closing";
import { createSprintsController } from "./sprints";
import { createStoriesController } from "./stories";

type ControllerDependencies = { config: Config; services: Services; auth: Auth };

export function createControllers({ config, services, auth }: ControllerDependencies) {
  return {
    requireActor: requireActor(auth, services),
    config: createConfigController(config),
    me: meController,
    people: createPeopleController(services),
    projects: createProjectsController(services),
    stories: createStoriesController(services),
    comments: createCommentsController(services),
    epics: createEpicsController(services),
    bugs: createBugsController(services),
    backlog: createBacklogController(services),
    archive: createArchiveController(services),
    sprints: createSprintsController(services),
    assignments: createAssignmentsController(services),
    board: createBoardController(services),
    acceptance: createAcceptanceController(services),
    sprintClosing: createSprintClosingController(services),
    burndown: createBurndownController(services),
    blocked: createBlockedController(services),
    myWork: createMyWorkController(services),
    notifications: createNotificationsController(services),
    retrospectives: createRetrospectivesController(services),
  };
}

export type Controllers = ReturnType<typeof createControllers>;
export type PeopleController = Controllers["people"];
export type ProjectsController = Controllers["projects"];
export type StoriesController = Controllers["stories"];
export type CommentsController = Controllers["comments"];
export type EpicsController = Controllers["epics"];
export type BugsController = Controllers["bugs"];
export type BacklogController = Controllers["backlog"];
export type ArchiveController = Controllers["archive"];
export type SprintsController = Controllers["sprints"];
export type AssignmentsController = Controllers["assignments"];
export type BoardController = Controllers["board"];
export type AcceptanceController = Controllers["acceptance"];
export type SprintClosingController = Controllers["sprintClosing"];
export type BurndownController = Controllers["burndown"];
export type BlockedController = Controllers["blocked"];
export type MyWorkController = Controllers["myWork"];
export type NotificationsController = Controllers["notifications"];
export type RetrospectivesController = Controllers["retrospectives"];
