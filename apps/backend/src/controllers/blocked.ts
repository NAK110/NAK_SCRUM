import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { keyParam } from "./params";
import { sendResult } from "./send";

export function createBlockedController(services: Services) {
  return {
    async mark(req: Request, res: Response) {
      const body = apiContract.markBlocked.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.markBlocked, await services.markBlocked(actorOf(res), keyParam(req), body.data.reason, new Date()));
    },

    async remove(req: Request, res: Response) {
      sendResult(res, apiContract.removeBlocked, await services.removeBlocked(actorOf(res), keyParam(req), new Date()));
    },
  };
}
