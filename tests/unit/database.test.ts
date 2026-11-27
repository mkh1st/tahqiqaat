import { verify } from "@node-rs/argon2";
import { expect, test } from "vitest";
import { seedAdmin } from "../../scripts/seed";
import { users } from "../../src/db/schema";
import { withTestDb } from "../helpers/testdb";

test("migrations enforce foreign keys and reject invalid phone numbers", () => withTestDb(async (db) => {
  await expect(db.$client.execute("INSERT INTO topics (id, department, title, question, created_by) VALUES ('t', 'fiqh', 'Title', 'Question', 'missing')")).rejects.toThrow(/FOREIGN KEY/);
  await expect(db.insert(users).values({ id: "u", name: "User", phone: "+88017xyz0000", pinHash: "hash" })).rejects.toThrow();
}));

test("seeding twice preserves the original PIN and creates one Super Admin", () => withTestDb(async (db) => {
  await seedAdmin(db, "+8801712345678", "123456");
  await seedAdmin(db, "+8801712345678", "654321");
  const rows = await db.select().from(users);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ role: "super_admin", mustChangePin: true });
  await expect(verify(rows[0].pinHash, "123456")).resolves.toBe(true);
}));
