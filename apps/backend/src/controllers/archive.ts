import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { keyParam } from "./params";
import { sendResult } from "./send";

export function createArchiveController(services: Services) {
  return {
    async archive(req: Request, res: Response) {
      sendResult(res, apiContract.archiveWorkItem, await services.archiveWorkItem(actorOf(res), keyParam(req), new Date()));
    },
  };
}
