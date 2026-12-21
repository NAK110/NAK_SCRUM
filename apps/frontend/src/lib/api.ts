import { apiContract, parseResponse, type ApiResponse, type ApiRoute } from "@nak/shared";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

async function fetchApi<R extends ApiRoute>(route: R): Promise<ApiResponse<R>> {
  const response = await fetch(route.path, { credentials: "same-origin" });
  if (!response.ok) throw new Error(`${route.path} failed with status ${response.status}`);
  return parseResponse(route, await response.json());
}

export const configQuery = {
  queryKey: ["config"],
  queryFn: () => fetchApi(apiContract.config),
  staleTime: Infinity,
};

export const meQuery = {
  queryKey: ["me"],
  queryFn: async () => {
    const response = await fetch(apiContract.me.path, { credentials: "same-origin" });
    if (response.status === 401) return null;
    if (!response.ok) throw new Error(`${apiContract.me.path} failed with status ${response.status}`);
    return parseResponse(apiContract.me, await response.json());
  },
};
