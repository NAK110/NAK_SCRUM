import type { Auth } from "../auth";
import type { Config } from "../config";
import type { Services } from "../services";
import { requireActor } from "./actor";
import { createCommentsController } from "./comments";
import { createConfigController } from "./config";
import { meController } from "./me";
import { createPeopleController } from "./people";
import { createProjectsController } from "./projects";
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
  };
}

export type Controllers = ReturnType<typeof createControllers>;
export type PeopleController = Controllers["people"];
export type ProjectsController = Controllers["projects"];
export type StoriesController = Controllers["stories"];
export type CommentsController = Controllers["comments"];
