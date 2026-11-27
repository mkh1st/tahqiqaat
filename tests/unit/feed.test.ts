import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { posts, topics, users } from "../../src/db/schema";
import { readFeed, parseFeed } from "../../src/lib/feed";
import { withTestDb } from "../helpers/testdb";

test("filters and paginates tied activity without losing topics", () => withTestDb(async (db) => {
  await db.insert(users).values({ id: "u", name: "Scholar", phone: "+8801712345678", pinHash: "hash" });
  await db.insert(topics).values(Array.from({ length: 22 }, (_, i): typeof topics.$inferInsert => ({
    id: String(i).padStart(2, "0"), title: "Topic", question: "Question", createdBy: "u",
    department: i === 0 ? "hadith" : "fiqh", lastActivityAt: 100,
    status: i === 0 ? "finalized" : "active",
  })));
  await db.insert(posts).values({ id: "paper", kind: "paper", topicId: "21", authorId: "u" });
  const first = await readFeed(db, parseFeed({ department: "fiqh", status: "active" }));
  expect(first.items).toHaveLength(20);
  expect(first.items[0]).toMatchObject({ id: "21", paperCount: 1, remarkCount: 0, approvedCount: 0 });
  const second = await readFeed(db, parseFeed({ department: "fiqh", status: "active", after: first.next }));
  expect(second.items.map(({ id }) => id)).toEqual(["01"]);
  expect(second.next).toBeUndefined();

  await db.update(topics).set({ lastActivityAt: 101 }).where(eq(topics.id, "00"));
  expect((await readFeed(db, parseFeed({ after: "invalid" }))).items[0].id).toBe("00");
  expect((await readFeed(db, parseFeed({ department: "hadith", status: "finalized" }))).items).toHaveLength(1);
  expect((await readFeed(db, parseFeed({ department: "hadith", status: "active" }))).items).toHaveLength(0);
}));
