"use server";

import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { ROLES, sessions, users } from "@/db/schema";
import { can } from "@/lib/authz";
import { normalizePhone, normalizePin } from "@/lib/phone";
import { requireUser } from "@/lib/session";

export async function manageUser(_previous: string, data: FormData): Promise<string> {
  const actor = await requireUser();
  if (!can(actor, "user.manage")) return "এই কাজের অনুমতি নেই।";

  const operation = data.get("operation");
  const target = data.get("id");
  const role = ROLES.find((value) => value === data.get("role"));
  const isBoardHead = data.has("head");
  const phone = normalizePhone(data.get("phone"));
  const pin = normalizePin(data.get("pin"));
  const name = String(data.get("name") ?? "").trim();
  if ((operation === "create" || operation === "update") && (!role || (isBoardHead && role !== "iftah_approver"))) {
    return "সঠিক ভূমিকা নির্বাচন করুন।";
  }
  if (operation === "create" && (!phone || !pin || !name || name.length > 120)) return "সঠিক নাম, মোবাইল নম্বর ও পিন দিন।";
  if (operation === "reset" && !pin) return "৪ বা ৬ সংখ্যার অস্থায়ী পিন দিন।";
  const pinHash = pin && (operation === "reset" || operation === "create") ? await hash(pin) : null;
  const db = await getDb();
  const saved = await db.transaction(async (tx) => {
    const current = await tx.query.users.findFirst({ where: eq(users.id, actor.id) });
    if (!can(current ?? null, "user.manage")) return false;
    if (operation === "create" && phone && pinHash && role) {
      const [row] = await tx.insert(users).values({ id: randomUUID(), name, phone, pinHash, role, isBoardHead, createdBy: actor.id })
        .onConflictDoNothing({ target: users.phone }).returning({ id: users.id });
      return !!row;
    }
    if (typeof target !== "string" || target === actor.id) return false;
    const updatedAt = Date.now();
    const scope = and(eq(users.id, target), ne(users.id, actor.id));
    const changes = operation === "update" && role ? { role, isBoardHead, updatedAt }
      : operation === "reset" && pinHash ? { pinHash, mustChangePin: true, failedPinAttempts: 0, lockedUntil: null, updatedAt }
      : operation === "deactivate" ? { isActive: false, isBoardHead: false, updatedAt }
      : null;
    if (!changes) return false;
    const [row] = await tx.update(users).set(changes).where(scope).returning({ id: users.id });
    if (!row) return false;
    await tx.delete(sessions).where(eq(sessions.userId, target));
    return true;
  });
  if (!saved) return "পরিবর্তন সংরক্ষণ করা যায়নি। তথ্য যাচাই করুন।";
  revalidatePath("/admin/users");
  return "সংরক্ষণ করা হয়েছে।";
}
