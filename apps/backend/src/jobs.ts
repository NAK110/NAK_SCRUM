import { scheduleDailyJob } from "./daily-job";
import { loadConfig } from "./config";
import { createDb } from "./db";
import { loadEnvFiles } from "./load-env";
import { createRepositories } from "./repositories";
import { createServices } from "./services";

loadEnvFiles();

const config = loadConfig(process.env);
const services = createServices({
  repositories: createRepositories(createDb(config.databaseUrl)),
  firstAdminEmail: config.firstAdminEmail,
});

scheduleDailyJob(services, { info: (message) => console.log(message), error: (message) => console.error(message) });
