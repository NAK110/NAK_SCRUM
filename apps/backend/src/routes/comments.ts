import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { CommentsController } from "../controllers";

export function createCommentsRouter(comments: CommentsController) {
  const router = Router();

  router.get(apiContract.showComments.path, comments.show);
  router.post(apiContract.addComment.path, comments.add);
  router.post(apiContract.editComment.path, comments.edit);

  return router;
}
