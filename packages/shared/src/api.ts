import { z } from "zod";
import { RefusalNameSchema } from "./refusals";

export const AppConfigSchema = z.object({
  appName: z.string(),
});
export type AppConfig = z.infer<typeof AppConfigSchema>;

export const PersonSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  email: z.string(),
  isAdministrator: z.boolean(),
});
export type Person = z.infer<typeof PersonSchema>;

export const MeSchema = z.object({ person: PersonSchema });
export type Me = z.infer<typeof MeSchema>;

export const RefusalSchema = z.object({ refusal: RefusalNameSchema });
export type RefusalBody = z.infer<typeof RefusalSchema>;

export const TestSignInRequestSchema = z.object({
  email: z.string(),
  name: z.string(),
});

export const apiContract = {
  config: { path: "/api/config", response: AppConfigSchema },
  me: { path: "/api/me", response: MeSchema },
} as const;

export type ApiRoute = (typeof apiContract)[keyof typeof apiContract];
export type ApiResponse<R extends ApiRoute> = z.infer<R["response"]>;

export function parseResponse<R extends ApiRoute>(route: R, data: unknown): ApiResponse<R> {
  // ? zod cannot tie the schema's output to the generic R, so the cast restates what parse guarantees.
  return route.response.parse(data) as ApiResponse<R>;
}
