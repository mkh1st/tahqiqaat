import { getDb } from "../src/db/client";
import { env } from "../src/lib/env";
import { seedAdmin } from "./seed";

async function main() {
  const db = await getDb();
  try {
    const config = env();
    await seedAdmin(db, config.SUPER_ADMIN_PHONE, config.SUPER_ADMIN_PIN);
  } finally {
    db.$client.close();
  }
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Super Admin seed failed.");
  process.exitCode = 1;
});
