import { prepareDatabase, testDatabaseUrl } from "./prepare-database";

export default async function setup() {
  await prepareDatabase(testDatabaseUrl);
}
