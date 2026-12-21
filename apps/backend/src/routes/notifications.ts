import { apiContract } from "@nak/shared";
import { Router } from "express";
import type { NotificationsController } from "../controllers";

export function createNotificationsRouter(notifications: NotificationsController) {
  const router = Router();

  router.get(apiContract.listNotifications.path, notifications.list);
  router.post(apiContract.readAllNotifications.path, notifications.readAll);
  router.post(apiContract.readNotification.path, notifications.read);

  return router;
}
