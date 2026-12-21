import { z } from "zod";

// ! Keep in sync with BETTER_AUTH_SECRET in .env.example. The placeholder is over 32 characters, so the length check alone would accept it.
const EXAMPLE_AUTH_SECRET = "replace-with-at-least-32-random-characters";

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "staging", "production"]).optional(),
    PORT: z.coerce.number().int().default(3000),
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z
      .string()
      .min(32)
      .refine((secret) => secret !== EXAMPLE_AUTH_SECRET, {
        message: "BETTER_AUTH_SECRET is still the placeholder from .env.example. Generate one with `openssl rand -base64 32`",
      }),
    BETTER_AUTH_URL: z.url(),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    FIRST_ADMIN_EMAIL: z.email(),
    APP_NAME: z.string().min(1).default("NAK Scrum"),
    ENABLE_TEST_SIGN_IN: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
  })
  // ! A missing NODE_ENV must not count as development, or a forgotten variable would expose test sign-in.
  .refine((env) => !env.ENABLE_TEST_SIGN_IN || env.NODE_ENV === "development" || env.NODE_ENV === "test", {
    message: "Test sign-in must never be enabled in production, so NODE_ENV must be development or test",
    path: ["ENABLE_TEST_SIGN_IN"],
  });

export type Config = {
  port: number;
  databaseUrl: string;
  authSecret: string;
  baseUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  firstAdminEmail: string;
  appName: string;
  testSignIn: boolean;
};

export function loadConfig(env: Record<string, string | undefined>): Config {
  const parsed = EnvSchema.parse(env);
  return {
    port: parsed.PORT,
    databaseUrl: parsed.DATABASE_URL,
    authSecret: parsed.BETTER_AUTH_SECRET,
    baseUrl: parsed.BETTER_AUTH_URL,
    googleClientId: parsed.GOOGLE_CLIENT_ID,
    googleClientSecret: parsed.GOOGLE_CLIENT_SECRET,
    firstAdminEmail: parsed.FIRST_ADMIN_EMAIL,
    appName: parsed.APP_NAME,
    testSignIn: parsed.ENABLE_TEST_SIGN_IN,
  };
}
