import { z } from "zod";

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().default(3000),
    DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32),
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
  .refine((env) => !(env.NODE_ENV === "production" && env.ENABLE_TEST_SIGN_IN), {
    message: "Test sign-in must never be enabled in production",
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
