import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const allowedDirectories = ["rules/"];
const allowedFiles = ["auth.ts", "db.ts", "main.ts"];

const importSpecifier = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

function reachesDatabase(specifier: string): boolean {
  return (
    specifier.startsWith("@prisma/") ||
    /(^|\/)generated\/prisma/.test(specifier) ||
    /(^|\/)db(\.ts|\.js)?$/.test(specifier)
  );
}

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "generated" ? [] : listSourceFiles(path);
    return entry.name.endsWith(".ts") ? [path] : [];
  });
}

export function findDatabaseAccessViolations(srcDir: string): string[] {
  return listSourceFiles(srcDir)
    .map((file) => relative(srcDir, file))
    .filter(
      (file) => !allowedFiles.includes(file) && !allowedDirectories.some((dir) => file.startsWith(dir)),
    )
    .filter((file) => {
      const source = readFileSync(join(srcDir, file), "utf8");
      return [...source.matchAll(importSpecifier)].some((match) => reachesDatabase(match[1]!));
    })
    .sort();
}
