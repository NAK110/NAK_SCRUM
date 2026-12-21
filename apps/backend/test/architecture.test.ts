import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findDatabaseAccessViolations } from "./support/database-access";

const srcDir = fileURLToPath(new URL("../src", import.meta.url));

describe("layers", () => {
  it("lets only the rules module, Better Auth, and startup code reach the database", () => {
    expect(findDatabaseAccessViolations(srcDir)).toEqual([]);
  });

  it("flags a route that reaches the database directly", () => {
    const fakeSrc = mkdtempSync(join(tmpdir(), "nak-src-"));
    mkdirSync(join(fakeSrc, "routes"));
    writeFileSync(join(fakeSrc, "routes", "people.ts"), 'import { db } from "../db";\n');
    writeFileSync(join(fakeSrc, "routes", "direct.ts"), 'import { PrismaClient } from "../generated/prisma/client";\n');
    writeFileSync(join(fakeSrc, "routes", "fine.ts"), 'import { createRules } from "../rules";\n');

    expect(findDatabaseAccessViolations(fakeSrc)).toEqual(["routes/direct.ts", "routes/people.ts"]);
  });
});
