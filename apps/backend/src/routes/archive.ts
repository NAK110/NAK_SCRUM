import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { ArchiveController } from "../controllers";

export function createArchiveRouter(archive: ArchiveController) {
  const router = Router();

  router.post(apiContract.archiveWorkItem.path, archive.archive);

  return router;
}
