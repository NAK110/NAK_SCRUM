import express from "express";
import { toNodeHandler } from "better-auth/node";
import type { Auth } from "./auth";
import type { Config } from "./config";
import type { Rules } from "./rules";
import { createApiRouter } from "./routes/api";

type AppDependencies = { config: Config; rules: Rules; auth: Auth };

export function createApp({ config, rules, auth }: AppDependencies) {
  const app = express();
  app.all("/api/auth/*splat", toNodeHandler(auth));
  app.use(express.json());
  app.use(createApiRouter({ config, rules, auth }));
  return app;
}
