import { defineConfig } from "@playwright/test";

// * Set all three per run, so two worktrees can run the browser tests at the same time. See the README.
const backendPort = Number(process.env.E2E_BACKEND_PORT ?? 3100);
const frontendPort = Number(process.env.E2E_FRONTEND_PORT ?? 5174);
const frontendUrl = `http://localhost:${frontendPort}`;

export const e2eDatabaseUrl = process.env.E2E_DATABASE_URL ?? "postgresql://nak:nak@localhost:5432/nak_scrum_e2e";
export const e2eFirstAdminEmail = "first.admin@nak.test";

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  // ! Every spec signs in the first Administrator in one shared database, so specs running side by side race to create them.
  workers: 1,
  use: { baseURL: frontendUrl },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: [
    {
      command: "pnpm --filter @nak/backend exec tsx src/main.ts",
      url: `http://localhost:${backendPort}/api/config`,
      reuseExistingServer: false,
      env: {
        NODE_ENV: "development",
        PORT: String(backendPort),
        DATABASE_URL: e2eDatabaseUrl,
        BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e",
        BETTER_AUTH_URL: frontendUrl,
        GOOGLE_CLIENT_ID: "e2e-client-id",
        GOOGLE_CLIENT_SECRET: "e2e-client-secret",
        FIRST_ADMIN_EMAIL: e2eFirstAdminEmail,
        ENABLE_TEST_SIGN_IN: "true",
      },
    },
    {
      command: `pnpm --filter @nak/frontend exec vite --port ${frontendPort}`,
      url: frontendUrl,
      reuseExistingServer: false,
      env: { BACKEND_URL: `http://localhost:${backendPort}` },
    },
  ],
});
