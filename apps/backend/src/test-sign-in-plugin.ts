import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { TestSignInRequestSchema } from "@nak/shared";
import type { Services } from "./services";

const source = { method: "test-sign-in" } as const;

export function testSignInPlugin(services: Services): BetterAuthPlugin {
  return {
    id: "test-sign-in",
    endpoints: {
      testSignIn: createAuthEndpoint(
        "/test/sign-in",
        { method: "POST", body: TestSignInRequestSchema },
        async (ctx) => {
          const { email, name } = ctx.body;
          const outcome = await services.signIn({ email, name, emailVerified: true }, new Date());
          if (!outcome.ok) {
            throw new APIError("FORBIDDEN", { code: outcome.refusal, message: outcome.refusal });
          }

          const { internalAdapter } = ctx.context;
          const existing = await internalAdapter.findUserByEmail(email);
          const user =
            existing?.user ??
            (await internalAdapter.createUser(
              { email: email.toLowerCase(), name, emailVerified: true },
              source,
            ));
          const session = await internalAdapter.createSession(user.id);
          await setSessionCookie(ctx, { session, user });
          return ctx.json({ ok: true });
        },
      ),
    },
  };
}
