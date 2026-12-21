import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { ProjectsController } from "../controllers";

export function createProjectsRouter(projects: ProjectsController) {
  const router = Router();

  router.get(apiContract.listProjects.path, projects.list);
  router.post(apiContract.createProject.path, projects.create);
  router.get(apiContract.showProject.path, projects.show);
  router.post(apiContract.replaceProductOwner.path, projects.replaceProductOwner);
  router.post(apiContract.replaceScrumMaster.path, projects.replaceScrumMaster);
  router.post(apiContract.addTeamMember.path, projects.addTeamMember);
  router.post(apiContract.removeTeamMember.path, projects.removeTeamMember);

  return router;
}
