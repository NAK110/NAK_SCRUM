import { apiContract, BoardQuerySchema } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { keyParam, projectIdParam } from "./params";
import { sendResult } from "./send";

export function createBoardController(services: Services) {
  return {
    async show(req: Request, res: Response) {
      const projectId = projectIdParam(req, res);
      if (projectId === null) return;
      const filter = BoardQuerySchema.safeParse(req.query);
      if (!filter.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.showBoard, await services.showBoard(actorOf(res), projectId, filter.data));
    },

    async move(req: Request, res: Response) {
      const body = apiContract.moveWorkItem.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.moveWorkItem, await services.moveWorkItem(actorOf(res), keyParam(req), body.data.status, new Date()));
    },
  };
}
