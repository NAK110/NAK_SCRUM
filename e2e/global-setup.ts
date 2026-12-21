import pg from "pg";
import { prepareDatabase } from "../apps/backend/test/prepare-database";
import { e2eDatabaseUrl } from "../playwright.config";

export default async function globalSetup() {
  await prepareDatabase(e2eDatabaseUrl);
  const client = new pg.Client({ connectionString: e2eDatabaseUrl });
  await client.connect();
  try {
    await client.query('TRUNCATE TABLE "session", "account", "verification", "user", "person", "project" CASCADE');
  } finally {
    await client.end();
  }
}
