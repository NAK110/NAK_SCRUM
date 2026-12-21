import type { Person } from "@nak/shared";
import { fromNodeHeaders } from "better-auth/node";
import type { NextFunction, Request, Response } from "express";
import type { Auth } from "../auth";
import type { Services } from "../services";
import { sendRefusal } from "./send";

export function requireActor(auth: Auth, services: Services) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!session) return sendRefusal(res, "NotSignedIn");

    const outcome = await services.identify(session.user.id, new Date());
    if (!outcome.ok) return sendRefusal(res, outcome.refusal);

    res.locals.actor = outcome.value;
    next();
  };
}

export function actorOf(res: Response): Person {
  return res.locals.actor as Person;
}
