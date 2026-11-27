import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { eq } from "drizzle-orm";
import { users } from "../src/db/schema";
import type { connectDb } from "../src/db/client";

export async function seedAdmin(
  db: Awaited<ReturnType<typeof connectDb>>,
  phone: string | undefined,
  pin: string | undefined,
) {
  if (!phone || !/^\+8801[0-9]{9}$/.test(phone) || !pin || !/^(?:[0-9]{4}|[0-9]{6})$/.test(pin)) {
    throw new Error("Set SUPER_ADMIN_PHONE to a Bangladeshi E.164 number and SUPER_ADMIN_PIN to 4 or 6 digits.");
  }

  await db.insert(users).values({
    id: randomUUID(),
    name: "Super Admin",
    phone,
    pinHash: await hash(pin),
    role: "super_admin",
  }).onConflictDoNothing({ target: users.phone });

  const existing = await db.query.users.findFirst({ where: eq(users.phone, phone) });
  if (existing?.role !== "super_admin" || !existing.isActive) {
    throw new Error("The configured phone belongs to an account that is not an active Super Admin.");
  }
}
