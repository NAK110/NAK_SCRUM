import { createApp } from "./app";
import { createAuth } from "./auth";
import { loadConfig } from "./config";
import { createDb } from "./db";
import { loadEnvFiles } from "./load-env";
import { createRepositories } from "./repositories";
import { createServices } from "./services";

loadEnvFiles();

const config = loadConfig(process.env);
const db = createDb(config.databaseUrl);
const services = createServices({
  repositories: createRepositories(db),
  firstAdminEmail: config.firstAdminEmail,
});
const auth = createAuth({ config, db, services });

createApp({ config, services, auth }).listen(config.port, () => {
  console.log(`API listening on port ${config.port}`);
});
