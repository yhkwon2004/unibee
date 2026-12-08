import { existsSync } from "node:fs";
import { refreshContests } from "../lib/refresh";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

refreshContests().then(({ snapshot: _snapshot, ...result }) => {
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
