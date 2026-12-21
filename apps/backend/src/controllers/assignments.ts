import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { keyParam } from "./params";
import { sendResult } from "./send";

export function createAssignmentsController(services: Services) {
  return {
    async assign(req: Request, res: Response) {
      const body = apiContract.assignWorkItem.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.assignWorkItem,
        await services.assignWorkItem(actorOf(res), keyParam(req), body.data.assigneeId, new Date()),
      );
    },

    async setTimeline(req: Request, res: Response) {
      const body = apiContract.setTimeline.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.setTimeline, await services.setTimeline(actorOf(res), keyParam(req), body.data, new Date()));
    },
  };
}
