import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { normalizeKey, projectIdParam } from "./params";
import { sendResult } from "./send";

function sprintIdParam(req: Request, res: Response): number | null {
  return projectIdParam(req, res);
}

export function createSprintsController(services: Services) {
  return {
    async list(req: Request, res: Response) {
      const projectId = projectIdParam(req, res);
      if (projectId === null) return;
      sendResult(res, apiContract.listSprints, await services.listSprints(actorOf(res), projectId));
    },

    async create(req: Request, res: Response) {
      const projectId = projectIdParam(req, res);
      if (projectId === null) return;
      const body = apiContract.createSprint.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.createSprint, await services.createSprint(actorOf(res), projectId, body.data));
    },

    async edit(req: Request, res: Response) {
      const sprintId = sprintIdParam(req, res);
      if (sprintId === null) return;
      const body = apiContract.editSprint.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.editSprint, await services.editSprint(actorOf(res), sprintId, body.data));
    },

    async addItem(req: Request, res: Response) {
      const sprintId = sprintIdParam(req, res);
      if (sprintId === null) return;
      const body = apiContract.addToSprint.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      const { key, assigneeId, timeline } = body.data;
      sendResult(res, apiContract.addToSprint, await services.addToSprint(actorOf(res), sprintId, normalizeKey(key), { now: new Date(), assigneeId, timeline }));
    },

    async removeItem(req: Request, res: Response) {
      const sprintId = sprintIdParam(req, res);
      if (sprintId === null) return;
      const body = apiContract.removeFromSprint.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.removeFromSprint, await services.removeFromSprint(actorOf(res), sprintId, normalizeKey(body.data.key), new Date()));
    },

    async orphanedWork(req: Request, res: Response) {
      const projectId = projectIdParam(req, res);
      if (projectId === null) return;
      sendResult(res, apiContract.listOrphanedWork, await services.listOrphanedWork(actorOf(res), projectId));
    },

    async start(req: Request, res: Response) {
      const sprintId = sprintIdParam(req, res);
      if (sprintId === null) return;
      sendResult(res, apiContract.startSprint, await services.startSprint(actorOf(res), sprintId, new Date()));
    },
  };
}
