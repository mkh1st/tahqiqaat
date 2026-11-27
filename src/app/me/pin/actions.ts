"use server";

import { hash } from "@node-rs/argon2";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { checkCredentials } from "@/lib/login";
import { normalizePin } from "@/lib/phone";
import { cookieOptions, newToken, requireUser, sessionCookie, sessionLifetime, tokenHash } from "@/lib/session";

export async function changePin(_previous: string, data: FormData): Promise<string> {
  const user = await requireUser(true);
  const oldPin = normalizePin(data.get("oldPin"));
  const pin = normalizePin(data.get("pin"));
  if (!oldPin || !pin || pin === oldPin || pin !== normalizePin(data.get("confirm"))) {
    return "নতুন পিন পুরোনো পিন থেকে আলাদা হতে হবে এবং দুবার একইভাবে লিখতে হবে।";
  }
  const checked = await checkCredentials(user.phone, oldPin);
  if (checked.user?.pinHash !== user.pinHash) return "বর্তমান পিন যাচাই করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।";

  const db = await getDb();
  const pinHash = await hash(pin);
  const token = newToken();
  const expiresAt = Date.now() + sessionLifetime;
  const changed = await db.transaction(async (tx) => {
    const [row] = await tx.update(users).set({ pinHash, mustChangePin: false, failedPinAttempts: 0, lockedUntil: null, updatedAt: Date.now() })
      .where(and(eq(users.id, user.id), eq(users.isActive, true), eq(users.pinHash, user.pinHash))).returning({ id: users.id });
    if (!row) return false;
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    await tx.insert(sessions).values({ id: tokenHash(token), userId: user.id, expiresAt });
    return true;
  });
  if (!changed) redirect("/login");
  (await cookies()).set(sessionCookie, token, cookieOptions(expiresAt));
  redirect("/");
}
