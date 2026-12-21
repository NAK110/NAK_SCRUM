import { defineConfig } from "prisma/config";
import { loadEnvFiles } from "./src/load-env";

loadEnvFiles();

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    // ! `prisma generate` runs on install, before any .env exists, so the URL needs a fallback.
    url: process.env.DATABASE_URL ?? "postgresql://nak:nak@localhost:5432/nak_scrum",
  },
});
