import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { env } from "@/lib/env";
import * as schema from "./schema";

export async function connectDb(url: string, authToken?: string) {
  const client = createClient({ url, authToken });
  try {
    if (url.startsWith("file:")) await client.execute("PRAGMA foreign_keys = ON");
    return drizzle(client, { schema });
  } catch (error) {
    client.close();
    throw error;
  }
}

let db: ReturnType<typeof connectDb> | undefined;

export function getDb() {
  const config = env();
  return (db ??= connectDb(config.TURSO_DATABASE_URL, config.TURSO_AUTH_TOKEN).catch((error) => {
    db = undefined;
    throw error;
  }));
}
