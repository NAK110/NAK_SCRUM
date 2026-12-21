import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { sendRefusal, sendResult } from "./send";

function idParam(req: Request, res: Response): number | null {
  const id = Number(req.params.id);
  if (Number.isInteger(id) && id > 0) return id;
  sendRefusal(res, "NotFound");
  return null;
}

type PersonChange = Services["addTeamMember"];

export function createProjectsController(services: Services) {
  function changeWithPerson(route: typeof apiContract.addTeamMember, change: PersonChange) {
    return async (req: Request, res: Response) => {
      const id = idParam(req, res);
      if (id === null) return;
      const body = route.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, route, await change(actorOf(res), id, body.data.personId));
    };
  }

  return {
    async list(_req: Request, res: Response) {
      const result = await services.listProjects(actorOf(res));
      sendResult(res, apiContract.listProjects, result.ok ? { ok: true, value: { projects: result.value } } : result);
    },

    async create(req: Request, res: Response) {
      const body = apiContract.createProject.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.createProject, await services.createProject(actorOf(res), body.data));
    },

    async show(req: Request, res: Response) {
      const id = idParam(req, res);
      if (id === null) return;
      sendResult(res, apiContract.showProject, await services.showProject(actorOf(res), id));
    },

    replaceProductOwner: changeWithPerson(apiContract.replaceProductOwner, services.replaceProductOwner),
    replaceScrumMaster: changeWithPerson(apiContract.replaceScrumMaster, services.replaceScrumMaster),
    addTeamMember: changeWithPerson(apiContract.addTeamMember, services.addTeamMember),
    removeTeamMember: changeWithPerson(apiContract.removeTeamMember, (actor, id, personId) => services.removeTeamMember(actor, id, personId, new Date())),
  };
}
