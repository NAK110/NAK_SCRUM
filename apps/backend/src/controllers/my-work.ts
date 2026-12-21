import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { sendResult } from "./send";

export function createMyWorkController(services: Services) {
  return {
    async show(_req: Request, res: Response) {
      sendResult(res, apiContract.showMyWork, await services.showMyWork(actorOf(res), new Date()));
    },
  };
}
