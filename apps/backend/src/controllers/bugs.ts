import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { keyParam, projectIdParam } from "./params";
import { sendResult } from "./send";

export function createBugsController(services: Services) {
  return {
    async create(req: Request, res: Response) {
      const projectId = projectIdParam(req, res);
      if (projectId === null) return;
      const body = apiContract.createBug.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.createBug,
        await services.createBug(actorOf(res), projectId, body.data, new Date()),
      );
    },

    async edit(req: Request, res: Response) {
      const body = apiContract.editBug.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.editBug,
        await services.editBug(actorOf(res), keyParam(req), body.data, new Date()),
      );
    },
  };
}
