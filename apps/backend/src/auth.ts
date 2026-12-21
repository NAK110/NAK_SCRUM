import { betterAuth } from "better-auth/minimal";
import { prismaAdapter } from "better-auth/adapters/prisma";
import type { Config } from "./config";
import type { Db } from "./db";
import type { Services } from "./services";
import { testSignInPlugin } from "./test-sign-in-plugin";

type AuthDependencies = { config: Config; db: Db; services: Services };

type Profile = { email?: string | null; name?: string | null; emailVerified?: boolean | null };

function signInWith(services: Services, profile: Profile) {
  return services.signIn(
    {
      email: profile.email ?? "",
      name: profile.name ?? "",
      emailVerified: profile.emailVerified ?? false,
    },
    new Date(),
  );
}

export function createAuth({ config, db, services }: AuthDependencies) {
  return betterAuth({
    baseURL: config.baseUrl,
    secret: config.authSecret,
    database: prismaAdapter(db, { provider: "postgresql" }),
    user: {
      modelName: "authUser",
      additionalFields: { personId: { type: "number", required: false, input: false } },
      validateUserInfo: async ({ user }) => {
        const outcome = await signInWith(services, user);
        if (!outcome.ok) return { error: outcome.refusal };
      },
    },
    session: { modelName: "authSession" },
    account: { modelName: "authAccount" },
    verification: { modelName: "authVerification" },
    socialProviders: {
      google: { clientId: config.googleClientId, clientSecret: config.googleClientSecret },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const outcome = await signInWith(services, user);
            if (!outcome.ok) return false;
            return { data: { ...user, personId: outcome.value.id } };
          },
        },
      },
    },
    plugins: config.testSignIn ? [testSignInPlugin(services)] : [],
  });
}

export type Auth = ReturnType<typeof createAuth>;
