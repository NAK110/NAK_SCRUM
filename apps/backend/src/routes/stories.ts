import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { StoriesController } from "../controllers";

export function createStoriesRouter(stories: StoriesController) {
  const router = Router();

  router.get(apiContract.showBacklog.path, stories.backlog);
  router.post(apiContract.createStory.path, stories.create);
  router.get(apiContract.showWorkItem.path, stories.show);
  router.post(apiContract.editStory.path, stories.edit);

  return router;
}
