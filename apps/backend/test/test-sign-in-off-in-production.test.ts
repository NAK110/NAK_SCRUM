import type { AddressInfo } from "node:net";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth";
import { loadConfig } from "../src/config";
import { createRules } from "../src/rules";
import { db } from "./helpers";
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
    const config = loadConfig(productionEnv);
    const rules = createRules({ db, firstAdminEmail: config.firstAdminEmail });
    const app = createApp({ config, rules, auth: createAuth({ config, db, rules }) });
    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const response = await fetch(`http://localhost:${port}/api/auth/test/sign-in`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: config.baseUrl },
        body: JSON.stringify({ email: config.firstAdminEmail, name: "Intruder" }),
      });

      expect(response.status).toBe(404);
      expect(response.headers.get("set-cookie")).toBeNull();
    } finally {
      server.close();
    }
  });
});
