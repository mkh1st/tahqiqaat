import { hash, verify } from "@node-rs/argon2";
import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { newToken, sessionLifetime, tokenHash } from "./session";

const windowMs = 15 * 60_000;
let dummyHash: Promise<string> | undefined;

export async function checkCredentials(phone: string, pin: string) {
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(users.phone, phone) });
  const now = Date.now();

  if (!user?.isActive || (user.lockedUntil && user.lockedUntil > now)) {
    await verify(await (dummyHash ??= hash(newToken())), pin);
    return { retryAfter: user?.isActive && user.lockedUntil ? user.lockedUntil - now : 0 };
  }

  const correct = await verify(user.pinHash, pin);
  if (!correct) {
    const attempts = sql<number>`case when ${users.lockedUntil} is not null then 1 else ${users.failedPinAttempts} + 1 end`;
    const [updated] = await db.update(users).set({
      failedPinAttempts: attempts,
      lockedUntil: sql`case when ${attempts} >= 5 then ${now + windowMs} else null end`,
    }).where(and(eq(users.id, user.id), eq(users.pinHash, user.pinHash), eq(users.isActive, true),
      or(isNull(users.lockedUntil), lte(users.lockedUntil, now)))).returning({ lockedUntil: users.lockedUntil });
    return { retryAfter: updated?.lockedUntil ? windowMs : 0 };
  }

  return { user };
}

export async function authenticate(phone: string, pin: string) {
  const result = await checkCredentials(phone, pin);
  if (!result.user) return { retryAfter: result.retryAfter };
  const user = result.user;
  const db = await getDb();
  const now = Date.now();
  const unchanged = and(eq(users.id, user.id), eq(users.pinHash, user.pinHash),
    eq(users.isActive, true), eq(users.failedPinAttempts, user.failedPinAttempts),
    user.lockedUntil === null ? isNull(users.lockedUntil) : eq(users.lockedUntil, user.lockedUntil));

  const token = newToken();
  const expiresAt = now + sessionLifetime;
  const created = await db.transaction(async (tx) => {
    const [updated] = await tx.update(users).set({ failedPinAttempts: 0, lockedUntil: null })
      .where(unchanged).returning({ id: users.id });
    if (!updated) return false;
    await tx.insert(sessions).values({ id: tokenHash(token), userId: user.id, expiresAt });
    return true;
  });
  return created ? { token, expiresAt, mustChangePin: user.mustChangePin } : { retryAfter: 0 };
}
