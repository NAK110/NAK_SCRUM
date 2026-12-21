import type { ApiResponse, ApiRoute } from "@nak/shared";
import type { Response } from "express";

export function sendJson<R extends ApiRoute>(res: Response, route: R, body: ApiResponse<R>) {
  res.json(route.response.parse(body));
}
