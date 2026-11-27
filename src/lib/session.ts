import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { env } from "@/lib/env";

export const sessionCookie = "tq_session";
export const sessionLifetime = 180 * 86400_000;
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("hex");

export function cookieOptions(expiresAt: number) {
  return {
    httpOnly: true,
    secure: new URL(env().APP_URL).protocol === "https:",
    sameSite: "lax" as const,
    path: "/",
    expires: new Date(expiresAt),
  };
}

export async function findSession(token: string | undefined) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const db = await getDb();
  const [result] = await db.select({ user: users, session: sessions }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, tokenHash(token)), gt(sessions.expiresAt, Date.now()), eq(users.isActive, true)));
  return result ?? null;
}

export async function requireUser(allowTemporary = false) {
  const result = await findSession((await cookies()).get(sessionCookie)?.value);
  if (!result) redirect("/login");
  if (result.user.mustChangePin && !allowTemporary) redirect("/me/pin");
  return result.user;
}

export async function purgeExpiredSessions() {
  const db = await getDb();
  await db.delete(sessions).where(lt(sessions.expiresAt, Date.now()));
}
