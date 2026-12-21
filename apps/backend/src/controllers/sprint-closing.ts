import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { normalizeKey, projectIdParam } from "./params";
import { sendResult } from "./send";

export function createSprintClosingController(services: Services) {
  return {
    async close(req: Request, res: Response) {
      const sprintId = projectIdParam(req, res);
      if (sprintId === null) return;
      const body = apiContract.closeSprint.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      const destinations = body.data.destinations.map((choice) => ({ ...choice, key: normalizeKey(choice.key) }));
      sendResult(res, apiContract.closeSprint, await services.closeSprint(actorOf(res), sprintId, destinations, new Date()));
    },
  };
}
