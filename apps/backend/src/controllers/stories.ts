import { apiContract, BacklogQuerySchema } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { keyParam, projectIdParam } from "./params";
import { sendResult } from "./send";

export function createStoriesController(services: Services) {
  return {
    async backlog(req: Request, res: Response) {
      const projectId = projectIdParam(req, res);
      if (projectId === null) return;
      const filter = BacklogQuerySchema.safeParse(req.query);
      if (!filter.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.showBacklog, await services.showBacklog(actorOf(res), projectId, filter.data));
    },

    async create(req: Request, res: Response) {
      const projectId = projectIdParam(req, res);
      if (projectId === null) return;
      const body = apiContract.createStory.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.createStory,
        await services.createStory(actorOf(res), projectId, body.data, new Date()),
      );
    },

    async show(req: Request, res: Response) {
      sendResult(res, apiContract.showWorkItem, await services.showWorkItem(actorOf(res), keyParam(req)));
    },

    async edit(req: Request, res: Response) {
      const body = apiContract.editStory.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.editStory,
        await services.editStory(actorOf(res), keyParam(req), body.data, new Date()),
      );
    },

    async createTask(req: Request, res: Response) {
      const body = apiContract.createTask.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.createTask,
        await services.createTask(actorOf(res), keyParam(req), body.data, new Date()),
      );
    },

    async editTask(req: Request, res: Response) {
      const body = apiContract.editTask.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.editTask, await services.editTask(actorOf(res), keyParam(req), body.data, new Date()));
    },
  };
}
