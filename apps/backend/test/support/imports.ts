import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const importSpecifier = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

export type ImportedModule = { specifier: string; typeOnly: boolean };

export function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "generated" ? [] : listSourceFiles(path);
    return entry.name.endsWith(".ts") ? [path] : [];
  });
}

export function sourceFilesIn(srcDir: string): string[] {
  return listSourceFiles(srcDir).map((file) => relative(srcDir, file));
}

export function importsOf(srcDir: string, file: string): ImportedModule[] {
  const source = readFileSync(join(srcDir, file), "utf8");
  return [...source.matchAll(importSpecifier)].map((match) => {
    const statementStart = Math.max(
      source.lastIndexOf("import ", match.index),
      source.lastIndexOf("export ", match.index),
    );
    return {
      specifier: match[1]!,
      typeOnly: /^(import|export)\s+type\b/.test(source.slice(statementStart)),
    };
  });
}
