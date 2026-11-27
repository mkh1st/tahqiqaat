import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { approvalEvents, posts, postRevisions, topics, users } from "../../src/db/schema";
import { decideRevision } from "../../src/lib/approval";
import { withTestDb } from "../helpers/testdb";

test("decisions are guarded, audited once under a race, and support revoking the effective snapshot", () => withTestDb(async (db) => {
  await db.insert(users).values([
    { id: "a", name: "Author", phone: "+8801712345678", pinHash: "hash", role: "iftah_approver", mustChangePin: false },
    { id: "b", name: "Approver", phone: "+8801812345678", pinHash: "hash", role: "iftah_approver", mustChangePin: false },
    { id: "c", name: "Admin", phone: "+8801912345678", pinHash: "hash", role: "super_admin", mustChangePin: false },
  ]);
  await db.insert(topics).values({ id: "t", department: "fiqh", title: "T", question: "Q", createdBy: "a", lastActivityAt: 1 });
  await db.insert(posts).values({ id: "p", kind: "paper", topicId: "t", authorId: "a" });
  await db.insert(postRevisions).values([
    { id: "r1", postId: "p", revNo: 1, body: "Old", createdBy: "a" },
    { id: "r2", postId: "p", revNo: 2, body: "Current", createdBy: "a" },
  ]);
  await db.update(posts).set({ currentRevisionId: "r2" }).where(eq(posts.id, "p"));
  const approve = { revisionId: "r2", decision: "approved" as const };
  expect(await decideRevision(db, "a", approve)).toBe(403);
  expect(await decideRevision(db, "b", { ...approve, revisionId: "r1" })).toBe(409);
  expect(await decideRevision(db, "b", { ...approve, decision: "declined", reason: "  " })).toBe(400);
  expect(await db.select().from(approvalEvents)).toHaveLength(0);

  const racing = await Promise.all([decideRevision(db, "b", approve), decideRevision(db, "c", approve)]);
  expect(racing.sort()).toEqual([200, 409]);
  expect(await db.select().from(approvalEvents)).toHaveLength(1);
  expect((await db.query.posts.findFirst())?.approvedRevisionId).toBe("r2");

  await db.insert(postRevisions).values({ id: "r3", postId: "p", revNo: 3, body: "New", createdBy: "a" });
  await db.update(posts).set({ currentRevisionId: "r3" }).where(eq(posts.id, "p"));
  expect(await decideRevision(db, "b", { ...approve, revisionId: "r3" })).toBe(200);
  expect(await decideRevision(db, "b", { revisionId: "r3", decision: "revoked", reason: "Recheck" })).toBe(200);
  expect((await db.query.posts.findFirst())?.approvedRevisionId).toBe("r2");
  expect(await decideRevision(db, "b", { revisionId: "r2", decision: "revoked", reason: "Recheck older snapshot" })).toBe(200);
  expect((await db.query.posts.findFirst())?.approvedRevisionId).toBeNull();
  expect((await db.query.topics.findFirst())?.lastActivityAt).toBeGreaterThan(1);
}));
