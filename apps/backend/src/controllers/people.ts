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

export function createPeopleController(services: Services) {
  return {
    async list(_req: Request, res: Response) {
      const result = await services.listPeople(actorOf(res));
      sendResult(res, apiContract.listPeople, result.ok ? { ok: true, value: { people: result.value } } : result);
    },

    async directory(_req: Request, res: Response) {
      const result = await services.listDirectory(actorOf(res));
      sendResult(res, apiContract.listDirectory, result.ok ? { ok: true, value: { people: result.value } } : result);
    },

    async invite(req: Request, res: Response) {
      const body = apiContract.invitePerson.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(res, apiContract.invitePerson, await services.invitePerson(actorOf(res), body.data, new Date()));
    },

    async cancelInvitation(req: Request, res: Response) {
      const id = idParam(req, res);
      if (id === null) return;
      const result = await services.cancelInvitation(actorOf(res), id, new Date());
      sendResult(res, apiContract.cancelInvitation, result.ok ? { ok: true, value: {} } : result);
    },

    async setAdministrator(req: Request, res: Response) {
      const id = idParam(req, res);
      if (id === null) return;
      const body = apiContract.setAdministrator.body.safeParse(req.body);
      if (!body.success) return void res.status(400).json({ error: "invalid_request" });
      sendResult(
        res,
        apiContract.setAdministrator,
        await services.setAdministrator(actorOf(res), id, body.data.isAdministrator),
      );
    },

    async deactivate(req: Request, res: Response) {
      const id = idParam(req, res);
      if (id === null) return;
      sendResult(res, apiContract.deactivatePerson, await services.deactivatePerson(actorOf(res), id, new Date()));
    },

    async reactivate(req: Request, res: Response) {
      const id = idParam(req, res);
      if (id === null) return;
      sendResult(res, apiContract.reactivatePerson, await services.reactivatePerson(actorOf(res), id));
    },
  };
}
