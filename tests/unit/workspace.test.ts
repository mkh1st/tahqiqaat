import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { topics, users, posts, postRevisions, approvalEvents } from "../../src/db/schema";
import { savePost, readWorkspace } from "../../src/lib/workspace";
import { withTestDb } from "../helpers/testdb";

test("revisions preserve approval, reject stale and foreign edits, and nest replies", () => withTestDb(async (db) => {
  const [author, reader] = await db.insert(users).values([
    { id: "a", name: "A", phone: "+8801712345678", pinHash: "hash", mustChangePin: false },
    { id: "b", name: "B", phone: "+8801812345678", pinHash: "hash", mustChangePin: false },
  ]).returning();
  await db.insert(topics).values([{ id: "t", department: "fiqh", title: "T", question: "Q", createdBy: "a", lastActivityAt: 1 },
    { id: "other", department: "fiqh", title: "Other", question: "Q", createdBy: "a" }]);
  const paper = await savePost(db, author, { topicId: "t", body: "Evidence", title: "Paper", files: [{ r2Key: "scan", mime: "image/webp", bytes: 100, width: 40, height: 50 }] });
  if (!paper) throw new Error("Paper creation failed");
  await db.update(postRevisions).set({ status: "approved" }).where(eq(postRevisions.id, paper.revisionId));
  await db.update(posts).set({ approvedRevisionId: paper.revisionId }).where(eq(posts.id, paper.postId));
  await db.insert(approvalEvents).values({ id: "approval", revisionId: paper.revisionId, postId: paper.postId, decision: "approved", decidedBy: "b", decidedAt: 2 });
  const edit = { topicId: "t", postId: paper.postId, baseRevisionId: paper.revisionId, body: "Edited", title: "Paper" };
  expect(await savePost(db, reader, edit)).toBeNull();
  expect(await savePost(db, author, edit)).toBeTruthy();
  expect(await savePost(db, author, edit)).toBeNull();
  expect(await savePost(db, reader, { topicId: "other", parentId: paper.postId, body: "Wrong topic" })).toBeNull();
  const reply = await savePost(db, reader, { topicId: "t", parentId: paper.postId, body: "Reply" });
  if (!reply) throw new Error("Reply creation failed");
  expect(await savePost(db, author, { topicId: "t", parentId: reply.postId, body: "Nested" })).toBeTruthy();

  const workspace = await readWorkspace(db, "t");
  expect(workspace?.topic.lastActivityAt).toBeGreaterThan(1);
  expect(workspace?.timeline.map(({ kind }) => kind)).toEqual(["approved", "edited"]);
  const row = workspace?.entries.find(({ post }) => post.id === paper.postId);
  expect(row?.revisions.map(({ id }) => workspace?.attachmentsByRevision.get(id)?.length)).toEqual([1, 1]);
  expect(row?.post.approvedRevisionId).toBe(paper.revisionId);
  expect(row?.revisions.map((r) => [r.revNo, r.status])).toEqual([[1, "approved"], [2, "pending"]]);
  expect(workspace?.entries.filter(({ post }) => post.kind === "remark")).toHaveLength(2);
}));
