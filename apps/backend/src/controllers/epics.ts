import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { keyParam, projectIdParam } from "./params";
import { sendResult } from "./send";

export function createEpicsController(services: Services) {
  return {
    async create(req: Request, res: Response) {
      const projectId = projectIdParam(req, res);
      if (projectId === null) return;
      const body = apiContract.createEpic.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.createEpic,
        await services.createEpic(actorOf(res), projectId, body.data, new Date()),
      );
    },

    async edit(req: Request, res: Response) {
      const body = apiContract.editEpic.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.editEpic,
        await services.editEpic(actorOf(res), keyParam(req), body.data, new Date()),
      );
    },
  };
}
