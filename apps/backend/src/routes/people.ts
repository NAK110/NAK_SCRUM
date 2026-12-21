import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { PeopleController } from "../controllers";

export function createPeopleRouter(people: PeopleController) {
  const router = Router();

  router.get(apiContract.listPeople.path, people.list);
  router.get(apiContract.listDirectory.path, people.directory);
  router.post(apiContract.invitePerson.path, people.invite);
  router.post(apiContract.cancelInvitation.path, people.cancelInvitation);
  router.post(apiContract.setAdministrator.path, people.setAdministrator);
  router.post(apiContract.deactivatePerson.path, people.deactivate);
  router.post(apiContract.reactivatePerson.path, people.reactivate);

  return router;
}
