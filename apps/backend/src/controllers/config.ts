import type { Request, Response } from "express";
import { apiContract } from "@nak/shared";
import type { Config } from "../config";
import { sendJson } from "./send";

export function createConfigController(config: Config) {
  return {
    show(_req: Request, res: Response) {
      sendJson(res, apiContract.config, { appName: config.appName, testSignIn: config.testSignIn });
    },
  };
}
