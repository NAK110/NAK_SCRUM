import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prepareDatabase, testDatabaseUrl } from "./prepare-database";

const deployDir = fileURLToPath(new URL("../../../deploy/", import.meta.url));

const baseUrl = new URL(testDatabaseUrl);
const baseName = baseUrl.pathname.slice(1);
const sourceName = `${baseName}_backup_source`;
const targetName = `${baseName}_backup_target`;

function urlFor(databaseName: string): string {
  const url = new URL(testDatabaseUrl);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

function connectionEnv(databaseName: string): Record<string, string> {
  return {
    PATH: process.env.PATH ?? "",
    PGHOST: baseUrl.hostname,
    PGPORT: baseUrl.port || "5432",
    PGUSER: decodeURIComponent(baseUrl.username),
    PGPASSWORD: decodeURIComponent(baseUrl.password),
    PGDATABASE: databaseName,
  };
}

function runScript(script: string, args: string[], env: Record<string, string>) {
  const result = spawnSync("sh", [join(deployDir, script), ...args], { env, encoding: "utf8" });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

async function withClient<T>(databaseName: string, work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: urlFor(databaseName) });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

async function recreateDatabase(databaseName: string, options: { empty: boolean }): Promise<void> {
  await withClient("postgres", async (admin) => {
    await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    if (options.empty) await admin.query(`CREATE DATABASE "${databaseName}"`);
  });
}

const workDirs: string[] = [];

function workDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "nak-backup-"));
  workDirs.push(dir);
  return dir;
}

function backupEnv(backupDir: string, secondLocation: string, extra: Record<string, string> = {}) {
  return {
    ...connectionEnv(sourceName),
    BACKUP_DIR: backupDir,
    BACKUP_SECOND_LOCATION: secondLocation,
    ...extra,
  };
}

function dumpsIn(dir: string): string[] {
  return readdirSync(dir).filter((name) => name.endsWith(".dump"));
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function backdate(file: string, days: number): void {
  utimesSync(file, daysAgo(days), daysAgo(days));
}

beforeAll(async () => {
  await recreateDatabase(sourceName, { empty: false });
  await prepareDatabase(urlFor(sourceName));
  await withClient(sourceName, (client) =>
    client.query(
      `INSERT INTO person (email, name, is_administrator) VALUES ('restore.me@nak.test', 'Restore Me', true)`,
    ),
  );
});

afterAll(async () => {
  await recreateDatabase(sourceName, { empty: false });
  await recreateDatabase(targetName, { empty: false });
  for (const dir of workDirs) rmSync(dir, { recursive: true, force: true });
});

describe("a nightly backup", () => {
  it("restores into an empty database with the data and the migration history intact", async () => {
    const backupDir = workDir();
    const secondLocation = workDir();

    const backup = runScript("backup.sh", [], backupEnv(backupDir, secondLocation));
    expect(backup.status, backup.output).toBe(0);
    const [dump] = dumpsIn(backupDir);
    expect(dump).toBeDefined();

    await recreateDatabase(targetName, { empty: true });
    const restore = runScript("restore.sh", [join(backupDir, dump!), targetName], connectionEnv(targetName));
    expect(restore.status, restore.output).toBe(0);

    const restored = await withClient(targetName, async (client) => ({
      people: (await client.query("SELECT email, name, is_administrator FROM person")).rows,
      migrations: (await client.query("SELECT count(*)::int AS total FROM _prisma_migrations")).rows[0].total,
    }));
    const original = await withClient(sourceName, async (client) =>
      (await client.query("SELECT count(*)::int AS total FROM _prisma_migrations")).rows[0].total,
    );
    expect(restored.people).toEqual([{ email: "restore.me@nak.test", name: "Restore Me", is_administrator: true }]);
    expect(restored.migrations).toBe(original);
  });

  it("copies each backup to the second location", () => {
    const backupDir = workDir();
    const secondLocation = workDir();

    const backup = runScript("backup.sh", [], backupEnv(backupDir, secondLocation));

    expect(backup.status, backup.output).toBe(0);
    expect(dumpsIn(secondLocation)).toEqual(dumpsIn(backupDir));
    expect(dumpsIn(secondLocation)).toHaveLength(1);
  });

  it("keeps 14 days of backups in both places and removes older ones", () => {
    const backupDir = workDir();
    const secondLocation = workDir();
    for (const place of [backupDir, secondLocation]) {
      for (const [name, age] of [
        [`${sourceName}-old.dump`, 15],
        [`${sourceName}-oldest-kept.dump`, 13],
        [`${sourceName}-recent.dump`, 1],
      ] as const) {
        const file = join(place, name);
        writeFileSync(file, "stand-in");
        backdate(file, age);
      }
      writeFileSync(join(place, "notes.txt"), "not a backup");
      backdate(join(place, "notes.txt"), 40);
    }

    const backup = runScript("backup.sh", [], backupEnv(backupDir, secondLocation));

    expect(backup.status, backup.output).toBe(0);
    for (const place of [backupDir, secondLocation]) {
      const names = readdirSync(place);
      expect(names).not.toContain(`${sourceName}-old.dump`);
      expect(names).toContain(`${sourceName}-oldest-kept.dump`);
      expect(names).toContain(`${sourceName}-recent.dump`);
      expect(names).toContain("notes.txt");
      expect(dumpsIn(place)).toHaveLength(3);
    }
  });

  it("logs BACKUP FAILED and exits with an error when the database can't be reached", () => {
    const backupDir = workDir();

    const backup = runScript(
      "backup.sh",
      [],
      backupEnv(backupDir, workDir(), { PGPASSWORD: "wrong-password" }),
    );

    expect(backup.status).not.toBe(0);
    expect(backup.output).toContain("BACKUP FAILED");
    expect(dumpsIn(backupDir)).toEqual([]);
    expect(readdirSync(backupDir)).toEqual([]);
  });

  it("logs BACKUP FAILED when the second location is missing", () => {
    const backupDir = workDir();
    const missing = join(workDir(), "not-mounted");

    const backup = runScript("backup.sh", [], backupEnv(backupDir, missing));

    expect(backup.status).not.toBe(0);
    expect(backup.output).toContain("BACKUP FAILED");
    expect(existsSync(missing)).toBe(false);
  });

  it("logs BACKUP FAILED when no second location is configured", () => {
    const env = backupEnv(workDir(), "");

    const backup = runScript("backup.sh", [], env);

    expect(backup.status).not.toBe(0);
    expect(backup.output).toContain("BACKUP FAILED");
    expect(backup.output).toContain("BACKUP_SECOND_LOCATION");
  });
});

describe("a restore", () => {
  it("refuses a database that already has tables, and leaves it unchanged", async () => {
    const backupDir = workDir();
    const backup = runScript("backup.sh", [], backupEnv(backupDir, workDir()));
    expect(backup.status, backup.output).toBe(0);

    const restore = runScript("restore.sh", [join(backupDir, dumpsIn(backupDir)[0]!), sourceName], connectionEnv(sourceName));

    expect(restore.status).not.toBe(0);
    expect(restore.output).toContain("not empty");
    const people = await withClient(sourceName, async (client) => (await client.query("SELECT count(*)::int AS total FROM person")).rows[0].total);
    expect(people).toBe(1);
  });

  it("refuses a file that is not a backup", async () => {
    const dir = workDir();
    const notABackup = join(dir, "broken.dump");
    writeFileSync(notABackup, "this is not a dump");
    mkdirSync(join(dir, "unused"));
    await recreateDatabase(targetName, { empty: true });

    const restore = runScript("restore.sh", [notABackup, targetName], connectionEnv(targetName));

    expect(restore.status).not.toBe(0);
    expect(restore.output).toContain("RESTORE FAILED");
  });
});

describe("the nightly schedule", () => {
  it("waits for the next BACKUP_TIME, never more than a day", () => {
    const schedule = runScript("backup-schedule.sh", ["--print-wait"], { PATH: process.env.PATH ?? "", BACKUP_TIME: "02:30" });

    expect(schedule.status, schedule.output).toBe(0);
    const seconds = Number(schedule.output.trim());
    expect(Number.isInteger(seconds)).toBe(true);
    expect(seconds).toBeGreaterThanOrEqual(0);
    expect(seconds).toBeLessThan(24 * 60 * 60);
  });

  it("refuses a BACKUP_TIME that is not HH:MM", () => {
    const schedule = runScript("backup-schedule.sh", ["--print-wait"], { PATH: process.env.PATH ?? "", BACKUP_TIME: "2am" });

    expect(schedule.status).not.toBe(0);
    expect(schedule.output).toContain("BACKUP_TIME");
  });
});
