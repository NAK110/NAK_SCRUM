import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { keyParam } from "./params";
import { sendResult } from "./send";

export function createAcceptanceController(services: Services) {
  return {
    async list(_req: Request, res: Response) {
      sendResult(res, apiContract.listAwaitingAcceptance, await services.listAwaitingAcceptance(actorOf(res)));
    },

    async accept(req: Request, res: Response) {
      sendResult(res, apiContract.acceptWorkItem, await services.acceptWorkItem(actorOf(res), keyParam(req), new Date()));
    },

    async sendBack(req: Request, res: Response) {
      const body = apiContract.sendBackWorkItem.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.sendBackWorkItem, await services.sendBackWorkItem(actorOf(res), keyParam(req), body.data, new Date()));
    },
  };
}
