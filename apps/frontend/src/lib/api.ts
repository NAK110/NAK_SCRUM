import {
  apiContract,
  parseResponse,
  pathFor,
  RefusalDetailsSchema,
  RefusalNameSchema,
  type ApiBody,
  type ApiResponse,
  type ApiRoute,
  type RefusalDetails,
  type RefusalName,
} from "@nak/shared";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

export class RefusalError extends Error {
  constructor(
    readonly refusal: RefusalName,
    readonly details: RefusalDetails = {},
  ) {
    super(refusal);
  }
}

type CallOptions<R extends ApiRoute> = { id?: number | string; query?: Record<string, string> } & (ApiBody<R> extends undefined ? {} : { body?: ApiBody<R> });

export async function callApi<R extends ApiRoute>(route: R, options: CallOptions<R> = {} as CallOptions<R>): Promise<ApiResponse<R>> {
  const body = "body" in options ? options.body : undefined;
  const search = options.query ? `?${new URLSearchParams(options.query)}` : "";
  const response = await fetch(pathFor(route, options.id) + search, {
    method: route.method,
    credentials: "same-origin",
    headers: route.method === "POST" ? { "content-type": "application/json" } : undefined,
    body: route.method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const refusal = RefusalNameSchema.safeParse((json as { refusal?: unknown } | null)?.refusal);
    if (refusal.success) throw new RefusalError(refusal.data, RefusalDetailsSchema.catch({}).parse(json));
    throw new Error(`${route.path} failed with status ${response.status}`);
  }
  return parseResponse(route, json);
}

export const configQuery = {
  queryKey: ["config"],
  queryFn: () => callApi(apiContract.config),
  staleTime: Infinity,
};

export const meQuery = {
  queryKey: ["me"],
  queryFn: async () => {
    try {
      return await callApi(apiContract.me);
    } catch (error) {
      const signedOut = error instanceof RefusalError && ["NotSignedIn", "PersonDeactivated"].includes(error.refusal);
      if (signedOut) return null;
      throw error;
    }
  },
};

export const peopleQuery = {
  queryKey: ["people"],
  queryFn: () => callApi(apiContract.listPeople),
};

export const projectsQuery = {
  queryKey: ["projects"],
  queryFn: () => callApi(apiContract.listProjects),
};

export const directoryQuery = {
  queryKey: ["directory"],
  queryFn: () => callApi(apiContract.listDirectory),
};

export const projectQuery = (id: number) => ({
  queryKey: ["projects", id],
  queryFn: () => callApi(apiContract.showProject, { id }),
});

export type BacklogFilterChoice = { type: string; epic: string; ready: string; search: string };

export const noBacklogFilter: BacklogFilterChoice = { type: "", epic: "", ready: "", search: "" };

export const backlogQuery = (projectId: number, filter: BacklogFilterChoice = noBacklogFilter) => ({
  queryKey: ["projects", projectId, "backlog", filter],
  queryFn: () =>
    callApi(apiContract.showBacklog, {
      id: projectId,
      query: Object.fromEntries(Object.entries(filter).filter(([, value]) => value.trim() !== "")),
    }),
});

export const sprintsQuery = (projectId: number) => ({
  queryKey: ["projects", projectId, "sprints"],
  queryFn: () => callApi(apiContract.listSprints, { id: projectId }),
});

export const retrospectiveQuery = (projectId: number, sprintId?: number) => ({
  queryKey: ["projects", projectId, "retrospective", sprintId ?? null],
  queryFn: () => callApi(apiContract.showRetrospective, { id: projectId, query: sprintId ? { sprintId: String(sprintId) } : {} }),
});

export const burndownQuery = (projectId: number, sprintId: number) => ({
  queryKey: ["projects", projectId, "sprints", sprintId, "burndown"],
  queryFn: () => callApi(apiContract.showBurndown, { id: sprintId }),
});

export const boardQuery = (projectId: number, assigneeId = "") => ({
  queryKey: ["projects", projectId, "board", assigneeId],
  queryFn: () => callApi(apiContract.showBoard, { id: projectId, query: assigneeId ? { assigneeId } : {} }),
});

// ! A refetch on window focus would swap in a newer version under the edit form and drop what the person typed, and the save would then pass the version check without warning. The version check on save tells the person about a newer version.
export const workItemQuery = (key: string) => ({
  queryKey: ["work-items", key],
  queryFn: () => callApi(apiContract.showWorkItem, { id: key }),
  refetchOnWindowFocus: false,
});

export const commentsQuery = (key: string) => ({
  queryKey: ["work-items", key, "comments"],
  queryFn: () => callApi(apiContract.showComments, { id: key }),
});

export const myWorkQuery = {
  queryKey: ["my-work"],
  queryFn: () => callApi(apiContract.showMyWork),
};

export const awaitingAcceptanceQuery = {
  queryKey: ["awaiting-acceptance"],
  queryFn: () => callApi(apiContract.listAwaitingAcceptance),
};

export const notificationsQuery = {
  queryKey: ["notifications"],
  queryFn: () => callApi(apiContract.listNotifications),
  refetchInterval: 30_000,
};
