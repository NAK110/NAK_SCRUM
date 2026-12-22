import { type ApiResponse, type ApiRoute, type RefusalDetails, type RefusalName } from "@nak/shared";
import type { Response } from "express";
import type { Result } from "../services";

const statusByRefusal: Partial<Record<RefusalName, number>> = {
  NotSignedIn: 401,
  PersonDeactivated: 401,
  NotAdministrator: 403,
  NotProjectMember: 403,
  NotScrumMaster: 403,
  NotProductOwner: 403,
  NotProductOwnerOrScrumMaster: 403,
  NotBugReporterProductOwnerOrScrumMaster: 403,
  NotCommentAuthor: 403,
  NotEntryAuthor: 403,
  NotScrumMasterOrTeamMember: 403,
  NotAssigneeOrScrumMaster: 403,
  NotFound: 404,
};

export function sendJson<R extends ApiRoute>(res: Response, route: R, body: ApiResponse<R>) {
  res.json(route.response.parse(body));
}

export function sendRefusal(res: Response, refusal: RefusalName, details?: RefusalDetails) {
  res.status(statusByRefusal[refusal] ?? 409).json({ refusal, ...details });
}

export function sendResult<R extends ApiRoute>(res: Response, route: R, result: Result<ApiResponse<R>>) {
  if (result.ok) sendJson(res, route, result.value);
  else sendRefusal(res, result.refusal, result.details);
}
