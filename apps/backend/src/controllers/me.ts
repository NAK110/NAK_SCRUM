import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import { actorOf } from "./actor";
import { sendJson } from "./send";

export const meController = {
  show(_req: Request, res: Response) {
    sendJson(res, apiContract.me, { person: actorOf(res) });
  },
};
