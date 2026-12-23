import { devUsers } from "@nak/shared";
import { loadConfig } from "./config";
import { createDb } from "./db";
import { loadEnvFiles } from "./load-env";
import { createRepositories } from "./repositories";
import { seedDevData } from "./seed-dev-data";

loadEnvFiles();

const config = loadConfig(process.env);
// ! Test sign-in lets anyone become these users, and the config only allows it in development and test.
if (!config.testSignIn) {
  console.error("Set ENABLE_TEST_SIGN_IN=true in .env.development before you seed development users.");
  process.exit(1);
}

const db = createDb(config.databaseUrl);
await seedDevData(createRepositories(db), new Date());
await db.$disconnect();
console.log(`Seeded ${devUsers.map((user) => user.email).join(", ")}`);
