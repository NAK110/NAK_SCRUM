import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { Auth } from "../auth";
import type { Config } from "../config";
import type { Rules } from "../rules";
import { actorOf, requireActor } from "./actor";
import { createPeopleRouter } from "./people";
import { sendJson } from "./send";

type ApiDependencies = { config: Config; rules: Rules; auth: Auth };

export function createApiRouter({ config, rules, auth }: ApiDependencies) {
  const router = Router();

  router.get(apiContract.config.path, (_req, res) => {
    sendJson(res, apiContract.config, { appName: config.appName });
  });

  router.use(requireActor(auth, rules));

  router.get(apiContract.me.path, (_req, res) => {
    sendJson(res, apiContract.me, { person: actorOf(res) });
  });

  router.use(createPeopleRouter(rules));

  return router;
}
