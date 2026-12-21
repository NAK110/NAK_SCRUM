import type { Request, Response } from "express";
import { sendRefusal } from "./send";

export function projectIdParam(req: Request, res: Response): number | null {
  const id = Number(req.params.id);
  if (Number.isInteger(id) && id > 0) return id;
  sendRefusal(res, "NotFound");
  return null;
}

export const keyParam = (req: Request) => String(req.params.id).toUpperCase();
