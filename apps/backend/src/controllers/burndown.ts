import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { projectIdParam } from "./params";
import { sendResult } from "./send";

export function createBurndownController(services: Services) {
  return {
    async show(req: Request, res: Response) {
      const sprintId = projectIdParam(req, res);
      if (sprintId === null) return;
      sendResult(res, apiContract.showBurndown, await services.showBurndown(actorOf(res), sprintId, new Date()));
    },
  };
}
