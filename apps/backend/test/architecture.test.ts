import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { findDatabaseAccessViolations } from "./support/database-access";

const srcDir = fileURLToPath(new URL("../src", import.meta.url));
const fakeSources: string[] = [];

afterEach(() => {
  for (const dir of fakeSources.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("layers", () => {
  it("lets only the rules module, Better Auth, and startup code reach the database", () => {
    expect(findDatabaseAccessViolations(srcDir)).toEqual([]);
  });

  it("flags a route that reaches the database directly", () => {
    const fakeSrc = mkdtempSync(join(tmpdir(), "nak-src-"));
    fakeSources.push(fakeSrc);
    mkdirSync(join(fakeSrc, "routes"));
    writeFileSync(join(fakeSrc, "routes", "people.ts"), 'import { db } from "../db";\n');
    writeFileSync(join(fakeSrc, "routes", "direct.ts"), 'import { PrismaClient } from "../generated/prisma/client";\n');
    writeFileSync(join(fakeSrc, "routes", "fine.ts"), 'import { createRules } from "../rules";\n');

    expect(findDatabaseAccessViolations(fakeSrc)).toEqual(["routes/direct.ts", "routes/people.ts"]);
  });
});
