import express from "express";
import { toNodeHandler } from "better-auth/node";
import type { Auth } from "./auth";
import type { Config } from "./config";
import { createControllers } from "./controllers";
import { createApiRouter } from "./routes/api";
import type { Services } from "./services";

type AppDependencies = { config: Config; services: Services; auth: Auth };

export function createApp({ config, services, auth }: AppDependencies) {
  const app = express();
  app.all("/api/auth/*splat", toNodeHandler(auth));
  app.use(express.json());
  app.use(createApiRouter(createControllers({ config, services, auth })));
  return app;
}
