import { apiContract, RetrospectiveQuerySchema } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { projectIdParam } from "./params";
import { sendResult } from "./send";

// * Every route id is a positive whole number, so Sprint and entry ids are read the same way as a Project id.
const idParam = projectIdParam;

export function createRetrospectivesController(services: Services) {
  return {
    async show(req: Request, res: Response) {
      const projectId = projectIdParam(req, res);
      if (projectId === null) return;
      const query = RetrospectiveQuerySchema.safeParse(req.query);
      if (!query.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.showRetrospective, await services.showRetrospective(actorOf(res), projectId, query.data.sprintId));
    },

    async add(req: Request, res: Response) {
      const sprintId = idParam(req, res);
      if (sprintId === null) return;
      const body = apiContract.addRetrospectiveEntry.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.addRetrospectiveEntry, await services.addRetrospectiveEntry(actorOf(res), sprintId, body.data, new Date()));
    },

    async edit(req: Request, res: Response) {
      const entryId = idParam(req, res);
      if (entryId === null) return;
      const body = apiContract.editRetrospectiveEntry.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.editRetrospectiveEntry, await services.editRetrospectiveEntry(actorOf(res), entryId, body.data, new Date()));
    },

    async delete(req: Request, res: Response) {
      const entryId = idParam(req, res);
      if (entryId === null) return;
      sendResult(res, apiContract.deleteRetrospectiveEntry, await services.deleteRetrospectiveEntry(actorOf(res), entryId));
    },
  };
}
