import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));

function read(path: string): string {
  return readFileSync(`${repositoryRoot}${path}`, "utf8");
}

function settingsInExample(): string[] {
  return [...read(".env.example").matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map((match) => match[1]!);
}

describe("the example settings file", () => {
  it("lists every setting the production Compose file reads", () => {
    const used = [...read("compose.production.yaml").matchAll(/\$\{([A-Z][A-Z0-9_]+)/g)].map((match) => match[1]!);

    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((name) => !settingsInExample().includes(name))).toEqual([]);
  });

  it("lists every setting the backend reads", () => {
    const schema = read("apps/backend/src/config.ts");
    const used = [...schema.matchAll(/^\s{4}([A-Z][A-Z0-9_]+):/gm)].map((match) => match[1]!);

    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((name) => !settingsInExample().includes(name))).toEqual([]);
  });

  it("holds no real secret", () => {
    const lines = read(".env.example").split("\n");
    const secretLines = lines.filter((line) => /^[A-Z_]*(SECRET|PASSWORD)[A-Z_]*=/.test(line));

    expect(secretLines.length).toBeGreaterThan(0);
    for (const line of secretLines) expect(line).toMatch(/=(|replace-with-.*)$/);
  });
});

describe("the production Compose file", () => {
  const compose = read("compose.production.yaml");

  it("does not publish PostgreSQL to the host", () => {
    const dbBlock = compose.match(/^ {2}db:\n(?: {4}.*\n|\n)+/m)?.[0] ?? "";

    expect(dbBlock).toContain("image: postgres");
    expect(dbBlock).not.toMatch(/^ {4}ports:/m);
  });

  it("publishes only the web container", () => {
    const publishers = [...compose.matchAll(/^ {2}(\w+):\n(?: {4}.*\n|\n)*?^ {4}ports:/gm)].map((match) => match[1]);

    expect(publishers).toEqual(["web"]);
  });

  it("keeps the database files in a named volume", () => {
    expect(compose).toMatch(/- db-data:\/var\/lib\/postgresql\/data/);
    expect(compose).toMatch(/^volumes:\n {2}db-data:/m);
  });

  it("makes the app wait for a successful migration", () => {
    expect(compose).toMatch(/migrate:\n\s+condition: service_completed_successfully/);
  });
});
