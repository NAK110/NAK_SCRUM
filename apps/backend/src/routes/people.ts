import { apiContract } from "@nak/shared";
import { Router, type Request, type Response } from "express";
import type { Rules } from "../rules";
import { sendRefusal, sendResult } from "./send";
import { actorOf } from "./actor";

function idParam(req: Request, res: Response): number | null {
  const id = Number(req.params.id);
  if (Number.isInteger(id) && id > 0) return id;
  sendRefusal(res, "NotFound");
  return null;
}

export function createPeopleRouter(rules: Rules) {
  const router = Router();

  router.get(apiContract.listPeople.path, async (_req, res) => {
    const result = await rules.listPeople(actorOf(res));
    sendResult(res, apiContract.listPeople, result.ok ? { ok: true, value: { people: result.value } } : result);
  });

  router.post(apiContract.invitePerson.path, async (req, res) => {
    const body = apiContract.invitePerson.body.safeParse(req.body);
    if (!body.success) return void res.status(400).json({ error: "invalid_request" });
    sendResult(res, apiContract.invitePerson, await rules.invitePerson(actorOf(res), body.data, new Date()));
  });

  router.post(apiContract.cancelInvitation.path, async (req, res) => {
    const id = idParam(req, res);
    if (id === null) return;
    const result = await rules.cancelInvitation(actorOf(res), id, new Date());
    sendResult(res, apiContract.cancelInvitation, result.ok ? { ok: true, value: {} } : result);
  });

  router.post(apiContract.setAdministrator.path, async (req, res) => {
    const id = idParam(req, res);
    if (id === null) return;
    const body = apiContract.setAdministrator.body.safeParse(req.body);
    if (!body.success) return void res.status(400).json({ error: "invalid_request" });
    sendResult(
      res,
      apiContract.setAdministrator,
      await rules.setAdministrator(actorOf(res), id, body.data.isAdministrator),
    );
  });

  router.post(apiContract.deactivatePerson.path, async (req, res) => {
    const id = idParam(req, res);
    if (id === null) return;
    sendResult(res, apiContract.deactivatePerson, await rules.deactivatePerson(actorOf(res), id, new Date()));
  });

  router.post(apiContract.reactivatePerson.path, async (req, res) => {
    const id = idParam(req, res);
    if (id === null) return;
    sendResult(res, apiContract.reactivatePerson, await rules.reactivatePerson(actorOf(res), id));
  });

  return router;
}
