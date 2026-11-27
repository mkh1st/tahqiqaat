import { migrate } from "drizzle-orm/libsql/migrator";
import { getDb } from "../src/db/client";

async function main() {
  const db = await getDb();
  try {
    await migrate(db, { migrationsFolder: "src/db/migrations" });
  } finally {
    db.$client.close();
  }
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Migration failed.");
  process.exitCode = 1;
});
