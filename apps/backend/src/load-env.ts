import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));

function readNodeEnvFromDotEnv(): string | undefined {
  try {
    return dotenv.parse(readFileSync(`${repositoryRoot}.env`)).NODE_ENV;
  } catch {
    return undefined;
  }
}

// * Precedence, highest first: the process environment, `.env.<NODE_ENV>`, then `.env`.
// * dotenv never overwrites a variable that is already set, so the order of `path` is the precedence.
export function loadEnvFiles(): void {
  const mode = process.env.NODE_ENV ?? readNodeEnvFromDotEnv();
  const paths = [...(mode ? [`${repositoryRoot}.env.${mode}`] : []), `${repositoryRoot}.env`];
  // ? Missing files are fine: Docker and CI pass every variable through the process environment.
  dotenv.config({ path: paths, quiet: true });
}
