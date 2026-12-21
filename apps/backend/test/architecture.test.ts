import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { findDatabaseAccessViolations } from "./support/database-access";
import { sourceFilesIn } from "./support/imports";
import { findLayerViolations } from "./support/layers";

const srcDir = fileURLToPath(new URL("../src", import.meta.url));
const fakeSources: string[] = [];

function givenSources(files: Record<string, string>): string {
  const fakeSrc = mkdtempSync(join(tmpdir(), "nak-src-"));
  fakeSources.push(fakeSrc);
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(fakeSrc, path)), { recursive: true });
    writeFileSync(join(fakeSrc, path), source);
  }
  return fakeSrc;
}

afterEach(() => {
  for (const dir of fakeSources.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("database access", () => {
  it("lets only the repositories, Better Auth, and startup code reach the database", () => {
    expect(findDatabaseAccessViolations(srcDir)).toEqual([]);
  });

  it("flags a route or a service that reaches the database directly", () => {
    const fakeSrc = givenSources({
      "routes/people.ts": 'import { db } from "../db";\n',
      "services/direct.ts": 'import { PrismaClient } from "../generated/prisma/client";\n',
      "routes/fine.ts": 'import { createPeopleController } from "../controllers/people";\n',
      "repositories/people.ts": 'import type { Tx } from "../db";\n',
    });

    expect(findDatabaseAccessViolations(fakeSrc)).toEqual(["routes/people.ts", "services/direct.ts"]);
  });
});

describe("layers", () => {
  it("lets each layer call only the one below it", () => {
    expect(findLayerViolations(srcDir)).toEqual([]);
  });

  it("accepts imports that follow the layers", () => {
    const fakeSrc = givenSources({
      "routes/people.ts": 'import type { PeopleController } from "../controllers";\n',
      "controllers/people.ts": 'import type { Auth } from "../auth";\nimport type { Services } from "../services";\nimport { sendJson } from "./send";\n',
      "services/people.ts": 'import type { Repositories } from "../repositories";\nimport { ok } from "./result";\n',
      "repositories/people.ts": 'import type { Tx } from "../db";\n',
    });

    expect(findLayerViolations(fakeSrc)).toEqual([]);
  });

  it("flags a layer that skips the one below it", () => {
    const fakeSrc = givenSources({
      "routes/people.ts": 'import type { Services } from "../services";\n',
      "controllers/people.ts": 'import { peopleRepository } from "../repositories/people";\n',
    });

    expect(findLayerViolations(fakeSrc)).toEqual([
      "controllers/people.ts -> repositories",
      "routes/people.ts -> services",
    ]);
  });

  it("flags a layer that calls the one above it", () => {
    const fakeSrc = givenSources({
      "controllers/people.ts": 'import { createPeopleRouter } from "../routes/people";\n',
      "services/people.ts": 'import { sendResult } from "../controllers/send";\n',
      "repositories/people.ts": 'import type { Services } from "../services";\n',
    });

    expect(findLayerViolations(fakeSrc)).toEqual([
      "controllers/people.ts -> routes",
      "repositories/people.ts -> services",
      "services/people.ts -> controllers",
    ]);
  });

  it("flags Express in a service or a repository", () => {
    const fakeSrc = givenSources({
      "services/people.ts": 'import type { Response } from "express";\n',
      "repositories/people.ts": 'import express from "express";\n',
      "controllers/people.ts": 'import type { Response } from "express";\n',
    });

    expect(findLayerViolations(fakeSrc)).toEqual(["repositories/people.ts -> express", "services/people.ts -> express"]);
  });

  it("flags a runtime import of Better Auth from a controller, and the config from a route or a service", () => {
    const fakeSrc = givenSources({
      "controllers/actor.ts": 'import { createAuth } from "../auth";\n',
      "routes/api.ts": 'import type { Config } from "../config";\n',
      "services/people.ts": 'import type { Config } from "../config";\n',
    });

    expect(findLayerViolations(fakeSrc)).toEqual([
      "controllers/actor.ts -> auth",
      "routes/api.ts -> config",
      "services/people.ts -> config",
    ]);
  });
});

describe("the clock", () => {
  it("is read by the controllers and the jobs, and never by a service", () => {
    const readers = sourceFilesIn(srcDir).filter(
      (file) => file.startsWith("services/") && /new Date\(\)|Date\.now\(\)/.test(readFileSync(join(srcDir, file), "utf8")),
    );

    expect(readers).toEqual([]);
  });
});
