import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { sendRefusal, sendResult } from "./send";

const keyParam = (req: Request) => String(req.params.id).toUpperCase();

function commentIdParam(req: Request, res: Response): number | null {
  const id = Number(req.params.id);
  if (Number.isInteger(id) && id > 0) return id;
  sendRefusal(res, "NotFound");
  return null;
}

export function createCommentsController(services: Services) {
  return {
    async show(req: Request, res: Response) {
      sendResult(res, apiContract.showComments, await services.showComments(actorOf(res), keyParam(req)));
    },

    async add(req: Request, res: Response) {
      const body = apiContract.addComment.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.addComment,
        await services.addComment(actorOf(res), keyParam(req), body.data, new Date()),
      );
    },

    async edit(req: Request, res: Response) {
      const commentId = commentIdParam(req, res);
      if (commentId === null) return;
      const body = apiContract.editComment.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.editComment,
        await services.editComment(actorOf(res), commentId, body.data, new Date()),
      );
    },
  };
}
