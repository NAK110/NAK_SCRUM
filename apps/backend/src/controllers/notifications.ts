import { apiContract } from "@nak/shared";
import type { Request, Response } from "express";
import type { Services } from "../services";
import { actorOf } from "./actor";
import { projectIdParam } from "./params";
import { sendResult } from "./send";

export function createNotificationsController(services: Services) {
  return {
    async list(_req: Request, res: Response) {
      sendResult(res, apiContract.listNotifications, await services.listNotifications(actorOf(res)));
    },

    async read(req: Request, res: Response) {
      const id = projectIdParam(req, res);
      if (id === null) return;
      sendResult(res, apiContract.readNotification, await services.markNotificationRead(actorOf(res), id, new Date()));
    },

    async readAll(_req: Request, res: Response) {
      sendResult(res, apiContract.readAllNotifications, await services.markAllNotificationsRead(actorOf(res), new Date()));
    },
  };
}
