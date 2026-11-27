import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { finalDocuments, posts, postRevisions, topics, users } from "@/db/schema";
import { changeFinalDoc } from "@/lib/final-doc";
import { hash } from "@/lib/final-ai";
import { withTestDb } from "../helpers/testdb";

test("source changes prevent publication and replacement keeps the earlier version", () => withTestDb(async (db) => {
  await db.insert(users).values([
    { id: "admin", name: "Admin", phone: "+8801712345678", pinHash: "hash", role: "super_admin", mustChangePin: false },
    { id: "head", name: "Head", phone: "+8801812345678", pinHash: "hash", role: "iftah_approver", isBoardHead: true, mustChangePin: false },
  ]);
  await db.insert(topics).values({ id: "t", department: "fiqh", title: "T", question: "Q", createdBy: "admin", lastActivityAt: 1 });
  const sections = { title: "T", question: "Q", evidences: "E", consensus: "C", ruling: "R" };
  const base = { ...sections, topicId: "t", generatedBy: "admin", contentHash: hash(sections), sourceRevisionIds: [], sourceHash: hash([]) };
  await db.insert(finalDocuments).values([
    { ...base, id: "previous", version: 1, status: "published", publishedAt: 1, publishedBy: "admin" },
    { ...base, id: "replacement", version: 2, status: "awaiting_signoff" },
  ]);
  const key = { docId: "replacement", expected: base.contentHash };
  expect(await changeFinalDoc(db, "admin", "t", { ...key, action: "approve" })).toBe(false);
  expect(await changeFinalDoc(db, "head", "t", { ...key, action: "approve" })).toBe(true);
  await db.insert(posts).values({ id: "p", kind: "paper", topicId: "t", authorId: "admin" });
  await db.insert(postRevisions).values({ id: "r", postId: "p", revNo: 1, body: "Approved", status: "approved", createdBy: "admin" });
  await db.update(posts).set({ currentRevisionId: "r", approvedRevisionId: "r" }).where(eq(posts.id, "p"));
  expect(await changeFinalDoc(db, "admin", "t", { ...key, action: "publish" })).toBe(false);
  expect(await changeFinalDoc(db, "admin", "t", { ...key, action: "refresh" })).toBe(true);
  const updated = await db.query.finalDocuments.findFirst({ where: eq(finalDocuments.id, "replacement") });
  const fresh = { ...key, expected: updated!.contentHash };
  expect(updated?.sourceRevisionIds).toEqual(["r"]);
  expect(await changeFinalDoc(db, "admin", "t", { ...fresh, action: "submit", sections: { ...sections, evidences: updated!.evidences } })).toBe(true);
  expect(await changeFinalDoc(db, "admin", "t", { ...fresh, action: "publish" })).toBe(false);
  expect(await changeFinalDoc(db, "head", "t", { ...fresh, action: "approve" })).toBe(true);
  expect(await changeFinalDoc(db, "admin", "t", { ...fresh, action: "publish" })).toBe(true);
  expect((await db.select().from(finalDocuments)).map(({ status }) => status).sort()).toEqual(["published", "superseded"]);
}));
