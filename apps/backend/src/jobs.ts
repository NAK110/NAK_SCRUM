import { loadConfig } from "./config";
import { loadEnvFiles } from "./load-env";

loadEnvFiles();
loadConfig(process.env);

// TODO: Daily reminders (issue 18) register their schedule here. Until then the process only stays alive so Compose can start it.
console.log("Scheduled jobs running. No jobs are registered yet.");
setInterval(() => {}, 2 ** 30);
