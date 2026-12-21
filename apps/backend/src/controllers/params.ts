import type { Request, Response } from "express";
import { sendRefusal } from "./send";

export function projectIdParam(req: Request, res: Response): number | null {
  const id = Number(req.params.id);
  if (Number.isInteger(id) && id > 0) return id;
  sendRefusal(res, "NotFound");
  return null;
}

// * Work Item keys are stored in upper case, and people may type them in lower case. The controllers normalise every key they pass on, so the services only see the stored form.
export const normalizeKey = (key: string) => key.toUpperCase();

export const keyParam = (req: Request) => normalizeKey(String(req.params.id));
