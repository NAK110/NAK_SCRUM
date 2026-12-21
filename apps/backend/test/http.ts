import type { AddressInfo } from "node:net";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth";
import { loadConfig } from "../src/config";
import { createRepositories } from "../src/repositories";
import { createServices } from "../src/services";
import { db, firstAdminEmail } from "./helpers";
import { testDatabaseUrl } from "./prepare-database";

const baseEnv = {
  DATABASE_URL: testDatabaseUrl,
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:5173",
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: "client-secret",
  FIRST_ADMIN_EMAIL: firstAdminEmail,
};

export async function startApp(env: Record<string, string> = {}) {
  const config = loadConfig({ ...baseEnv, ...env });
  const services = createServices({
    repositories: createRepositories(db),
    firstAdminEmail: config.firstAdminEmail,
  });
  const server = createApp({ config, services, auth: createAuth({ config, db, services }) }).listen(0);
  const url = `http://localhost:${(server.address() as AddressInfo).port}`;

  async function request(path: string, init: { method?: string; body?: unknown; cookie?: string } = {}) {
    const response = await fetch(url + path, {
      method: init.method ?? "GET",
      headers: {
        "content-type": "application/json",
        origin: config.baseUrl,
        ...(init.cookie ? { cookie: init.cookie } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
  }

  async function signInAs(email: string, name: string): Promise<string> {
    const response = await request("/api/auth/test/sign-in", { method: "POST", body: { email, name } });
    const cookie = response.headers.getSetCookie().map((line) => line.split(";")[0]).join("; ");
    if (response.status !== 200 || !cookie) throw new Error(`test sign-in failed: ${response.status}`);
    return cookie;
  }

  return { request, signInAs, close: () => server.close() };
}
