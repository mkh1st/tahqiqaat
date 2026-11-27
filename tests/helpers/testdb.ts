import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { inject } from "vitest";
import { migrate } from "drizzle-orm/libsql/migrator";
import { connectDb } from "../../src/db/client";

export async function withTestDb(run: (db: Awaited<ReturnType<typeof connectDb>>) => Promise<void>) {
  await mkdir(".data", { recursive: true });
  const path = `./.data/test-${inject("databaseRun")}-${randomUUID()}.db`;
  let db: Awaited<ReturnType<typeof connectDb>> | undefined;
  try {
    db = await connectDb(`file:${path}`);
    await migrate(db, { migrationsFolder: "src/db/migrations" });
    await run(db);
  } finally {
    db?.$client.close();

  }
}
