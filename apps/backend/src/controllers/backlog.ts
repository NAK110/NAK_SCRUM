import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { keyParam, normalizeKey } from "./params";
import { sendResult } from "./send";

export function createBacklogController(services: Services) {
  return {
    async setStoryPoints(req: Request, res: Response) {
      const body = apiContract.setStoryPoints.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.setStoryPoints,
        await services.setStoryPoints(actorOf(res), keyParam(req), body.data.storyPoints, new Date()),
      );
    },

    async rank(req: Request, res: Response) {
      const body = apiContract.rankBacklogItem.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      const afterKey = body.data.afterKey ? normalizeKey(body.data.afterKey) : null;
      sendResult(res, apiContract.rankBacklogItem, await services.rankBacklogItem(actorOf(res), keyParam(req), afterKey));
    },
  };
}
