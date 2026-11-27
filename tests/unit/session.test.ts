import { eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { getDb } from "../../src/db/client";
import { sessions, users } from "../../src/db/schema";
import { authenticate } from "../../src/lib/login";
import { findSession, tokenHash } from "../../src/lib/session";
import { seedAdmin } from "../../scripts/seed";
import { withTestDb } from "../helpers/testdb";

vi.mock("../../src/db/client", async (original) => ({
  ...await original<typeof import("../../src/db/client")>(),
  getDb: vi.fn(),
}));

test("five bad PINs lock an account and deactivation invalidates its session", () => withTestDb(async (db) => {
  vi.mocked(getDb).mockResolvedValue(db);
  const phone = "+8801712345678";
  await seedAdmin(db, phone, "123456");

  for (let attempt = 1; attempt <= 5; attempt++) {
    const result = await authenticate(phone, "111111");
    expect(result.token).toBeUndefined();
    expect(Boolean(result.retryAfter)).toBe(attempt === 5);
  }
  expect((await authenticate(phone, "123456")).token).toBeUndefined();

  await db.update(users).set({ lockedUntil: Date.now() - 1 }).where(eq(users.phone, phone));
  const result = await authenticate(phone, "123456");
  expect(result.mustChangePin).toBe(true);
  expect(result.token).toBeDefined();
  const session = await findSession(result.token);
  expect(session?.session.id).toBe(tokenHash(result.token!));
  expect(await db.select().from(sessions)).toHaveLength(1);

  await db.update(users).set({ isActive: false }).where(eq(users.phone, phone));
  expect(await findSession(result.token)).toBeNull();
}));
