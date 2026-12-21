import { apiContract } from "@nak/shared";
import { Router } from "express";
import { fromNodeHeaders } from "better-auth/node";
import type { Auth } from "../auth";
import type { Config } from "../config";
import type { Rules } from "../rules";
import { sendJson } from "./send";

type ApiDependencies = { config: Config; rules: Rules; auth: Auth };

export function createApiRouter({ config, rules, auth }: ApiDependencies) {
  const router = Router();

  router.get(apiContract.config.path, (_req, res) => {
    sendJson(res, apiContract.config, { appName: config.appName });
  });

  router.get(apiContract.me.path, async (req, res) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) {
      res.status(401).json({ refusal: "NotSignedIn" });
      return;
    }
    const outcome = await rules.identify(session.user.id, new Date());
    if (!outcome.ok) {
      res.status(401).json({ refusal: outcome.refusal });
      return;
    }
    sendJson(res, apiContract.me, { person: outcome.value });
  });

  return router;
}
