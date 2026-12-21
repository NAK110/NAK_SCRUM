import { createApp } from "./app";
import { createAuth } from "./auth";
import { loadConfig } from "./config";
import { createDb } from "./db";
import { createRules } from "./rules";

const config = loadConfig(process.env);
const db = createDb(config.databaseUrl);
const rules = createRules({ db, firstAdminEmail: config.firstAdminEmail });
const auth = createAuth({ config, db, rules });

createApp({ config, rules, auth }).listen(config.port, () => {
  console.log(`API listening on port ${config.port}`);
});
