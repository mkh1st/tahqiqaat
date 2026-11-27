import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import type { getDb } from "@/db/client";
import { approvalEvents, attachments, finalDocuments, postRevisions, posts, topics, users } from "@/db/schema";
import { attachmentLimit } from "./upload-spec";
import { can } from "./authz";

type Db = Awaited<ReturnType<typeof getDb>>;
type Actor = Pick<typeof users.$inferSelect, "id" | "role" | "isActive" | "mustChangePin">;
type File = Pick<typeof attachments.$inferInsert, "r2Key" | "mime" | "bytes" | "width" | "height">;
type Input = { topicId: string; parentId?: string; postId?: string; baseRevisionId?: string; body: string; title?: string; files?: File[] };

export async function savePost(db: Db, actor: Actor, input: Input) {
  const body = input.body.trim();
  const title = input.title?.trim();
  if (!body || body.length > 24000 || (title && title.length > 180)) return null;

  return db.transaction(async (tx) => {
    const currentActor = await tx.query.users.findFirst({ where: eq(users.id, actor.id) });
    if (!currentActor || !can(currentActor, "topic.read")) return null;
    const topic = await tx.query.topics.findFirst({ where: eq(topics.id, input.topicId) });
    if (!topic) return null;
    const now = Date.now();
    const postId = input.postId ?? randomUUID();
    const revisionId = randomUUID();
    let revNo = 1;
    let priorFiles: (typeof attachments.$inferSelect)[] = [];
    let kind: "paper" | "remark" = input.parentId ? "remark" : "paper";
    if (input.postId) {
      const post = await tx.query.posts.findFirst({ where: and(eq(posts.id, postId), eq(posts.topicId, topic.id)) });
      if (!post?.currentRevisionId || post.currentRevisionId !== input.baseRevisionId ||
          !can(currentActor, "post.edit (new revision)", { authorId: post.authorId })) return null;
      const previous = await tx.query.postRevisions.findFirst({ where: eq(postRevisions.id, post.currentRevisionId) });
      if (!previous || previous.postId !== postId) return null;
      priorFiles = await tx.query.attachments.findMany({ where: eq(attachments.revisionId, previous.id), orderBy: [asc(attachments.sortOrder)] });
      revNo = previous.revNo + 1;
      kind = post.kind;
    } else {
      if (!can(currentActor, kind === "paper" ? "post.create" : "remark.create")) return null;
      if (input.parentId && !await tx.query.posts.findFirst({
        where: and(eq(posts.id, input.parentId), eq(posts.topicId, topic.id)),
      })) return null;
    }
    if (kind === "paper" && !title) return null;
    const files = [...priorFiles, ...(input.files ?? []).map((file) => ({ ...file, uploadedBy: actor.id, pageCount: null }))];
    if (files.length > attachmentLimit || new Set(files.map((file) => file.r2Key)).size !== files.length) return null;
    if (!input.postId) await tx.insert(posts).values({
      id: postId, topicId: topic.id, authorId: actor.id, kind, parentPostId: input.parentId, createdAt: now, updatedAt: now,
    });
    await tx.insert(postRevisions).values({
      id: revisionId, postId, revNo, body, title: kind === "paper" ? title : null, createdBy: actor.id, createdAt: now,
    });
    if (files.length) await tx.insert(attachments).values(files.map((file, sortOrder) => ({
      ...file, id: randomUUID(), revisionId, sortOrder, createdAt: now,
    })));
    await tx.update(posts).set({ currentRevisionId: revisionId, updatedAt: now }).where(eq(posts.id, postId));
    await tx.update(topics).set({ lastActivityAt: sql`max(${topics.lastActivityAt}, ${now})` }).where(eq(topics.id, topic.id));
    return { postId, revisionId };
  });
}

export async function readWorkspace(db: Db, topicId: string) {
  const topic = await db.query.topics.findFirst({ where: eq(topics.id, topicId) });
  if (!topic) return null;
  const [rows, reviews, publications, files] = await Promise.all([
    db.select({ post: posts, revision: postRevisions, author: users.name, role: users.role })
      .from(posts).innerJoin(users, eq(posts.authorId, users.id))
      .innerJoin(postRevisions, eq(posts.id, postRevisions.postId))
      .where(eq(posts.topicId, topicId)).orderBy(asc(posts.createdAt), asc(posts.id), asc(postRevisions.revNo)),
    db.select({ event: approvalEvents, name: users.name }).from(approvalEvents)
      .innerJoin(posts, eq(posts.id, approvalEvents.postId)).innerJoin(users, eq(users.id, approvalEvents.decidedBy))
      .where(eq(posts.topicId, topicId)).orderBy(asc(approvalEvents.decidedAt), asc(approvalEvents.id)),
    db.select({ id: finalDocuments.id, at: finalDocuments.publishedAt, status: finalDocuments.status, sourceHash: finalDocuments.sourceHash })
      .from(finalDocuments).where(eq(finalDocuments.topicId, topicId)),
    db.select({ id: attachments.id, revisionId: attachments.revisionId, width: attachments.width, height: attachments.height })
      .from(attachments).innerJoin(postRevisions, eq(postRevisions.id, attachments.revisionId))
      .innerJoin(posts, eq(posts.id, postRevisions.postId)).where(eq(posts.topicId, topicId))
      .orderBy(asc(attachments.sortOrder)),
  ]);
  const entries = new Map<string, Omit<(typeof rows)[number], "revision"> & { revisions: (typeof rows)[number]["revision"][] }>();
  for (const { post, revision, author, role } of rows) {
    const entry = entries.get(post.id);
    if (entry) entry.revisions.push(revision);
    else entries.set(post.id, { post, author, role, revisions: [revision] });
  }
  const timeline = [
    ...reviews.map(({ event, name }) => ({ id: event.id, at: event.decidedAt, kind: event.decision, name, reason: event.reason, postId: event.postId, revisionId: event.revisionId })),
    ...rows.filter(({ revision }) => revision.revNo > 1).map(({ post, revision, author }) =>
      ({ id: revision.id, at: revision.createdAt, kind: "edited" as const, name: author, reason: null, postId: post.id, revisionId: revision.id })),
    ...publications.flatMap(({ id, at }) => at === null ? [] :
      [{ id, at, kind: "published" as const, name: "", reason: null, postId: null, revisionId: null }]),
  ].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  const attachmentsByRevision = new Map<string, typeof files>();
  for (const file of files) {
    const group = attachmentsByRevision.get(file.revisionId) ?? [];
    group.push(file);
    attachmentsByRevision.set(file.revisionId, group);
  }
  return { topic, attachmentsByRevision, entries: [...entries.values()], timeline, published: publications.find(({ status }) => status === "published") };
}

export type WorkspaceEntry = NonNullable<Awaited<ReturnType<typeof readWorkspace>>>["entries"][number];
