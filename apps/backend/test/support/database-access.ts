import { importsOf, sourceFilesIn } from "./imports";

const allowedDirectories = ["repositories/"];
const allowedFiles = ["auth.ts", "db.ts", "jobs.ts", "main.ts", "seed-dev.ts"];

function reachesDatabase(specifier: string): boolean {
  return (
    specifier.startsWith("@prisma/") ||
    /(^|\/)generated\/prisma/.test(specifier) ||
    /(^|\/)db(\.ts|\.js)?$/.test(specifier)
  );
}

export function findDatabaseAccessViolations(srcDir: string): string[] {
  return sourceFilesIn(srcDir)
    .filter(
      (file) => !allowedFiles.includes(file) && !allowedDirectories.some((dir) => file.startsWith(dir)),
    )
    .filter((file) => importsOf(srcDir, file).some(({ specifier }) => reachesDatabase(specifier)))
    .sort();
}
