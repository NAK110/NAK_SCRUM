import { afterAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config";
import { db } from "./helpers";
import { startApp } from "./http";
import { testDatabaseUrl } from "./prepare-database";

const productionEnv = {
  NODE_ENV: "production",
  DATABASE_URL: testDatabaseUrl,
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "https://scrum.nak.test",
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: "client-secret",
  FIRST_ADMIN_EMAIL: "first.admin@nak.test",
};

const { NODE_ENV: _omitted, ...envWithoutNodeEnv } = productionEnv;

afterAll(() => db.$disconnect());

describe("test-only sign-in in production", () => {
  it("stops the server from starting when it is switched on", () => {
    expect(() => loadConfig({ ...productionEnv, ENABLE_TEST_SIGN_IN: "true" })).toThrow(
      /never be enabled in production/,
    );
  });

  it("stops the server from starting when NODE_ENV is missing", () => {
    expect(() => loadConfig({ ...envWithoutNodeEnv, ENABLE_TEST_SIGN_IN: "true" })).toThrow(
      /never be enabled in production/,
    );
  });

  it("starts in staging but keeps test sign-in off there", () => {
    const staging = { ...productionEnv, NODE_ENV: "staging" };

    expect(() => loadConfig(staging)).not.toThrow();
    expect(() => loadConfig({ ...staging, ENABLE_TEST_SIGN_IN: "true" })).toThrow(
      /never be enabled in production/,
    );
  });

  it("is not reachable when the server runs in production", async () => {
    const app = await startApp({ NODE_ENV: "production", BETTER_AUTH_URL: productionEnv.BETTER_AUTH_URL });
    try {
      const response = await app.request("/api/auth/test/sign-in", {
        method: "POST",
        body: { email: productionEnv.FIRST_ADMIN_EMAIL, name: "Intruder" },
      });

      expect(response.status).toBe(404);
      expect(response.headers.get("set-cookie")).toBeNull();
    } finally {
      app.close();
    }
  });
});
