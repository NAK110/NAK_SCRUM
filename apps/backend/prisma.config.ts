import { defineConfig } from "prisma/config";

try {
  process.loadEnvFile("../../.env");
} catch {
  // ? .env is optional: CI and Docker pass DATABASE_URL directly.
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    // ! `prisma generate` runs on install, before any .env exists, so the URL needs a fallback.
    url: process.env.DATABASE_URL ?? "postgresql://nak:nak@localhost:5432/nak_scrum",
  },
});
