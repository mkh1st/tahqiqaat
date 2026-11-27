import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";

const database = `./.data/test-${randomUUID()}.db`;
try {
  const result = spawnSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)], {
    env: { ...process.env, TAHQIQ_TEST_DB: database },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    await rm(database + suffix, { force: true, recursive: true, maxRetries: 10, retryDelay: 100 });
  }
}
