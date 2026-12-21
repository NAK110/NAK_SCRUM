import { defineConfig } from "vitest/config";
import { loadEnvFiles } from "./src/load-env";

loadEnvFiles();

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    fileParallelism: false,
  },
});
