import { randomUUID } from "node:crypto";
import { and, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { getDb } from "@/db/client";
import { aiGenerations, finalDocSignoffs, finalDocuments, posts, postRevisions, topics, users } from "@/db/schema";
import { can } from "./authz";
import { env } from "./env";
import { fields, hash, modelDraft, quorum, sectionsSchema } from "./final-ai";

type Db = Awaited<ReturnType<typeof getDb>>;
type Reader = Pick<Db, "select" | "query">;
export const approvedSources = (db: Reader, topicId: string) => db.select({
  id: postRevisions.id, title: postRevisions.title, body: postRevisions.body, author: users.name, createdAt: postRevisions.createdAt,
}).from(posts).innerJoin(postRevisions, eq(posts.approvedRevisionId, postRevisions.id))
  .innerJoin(users, eq(posts.authorId, users.id))
  .where(and(eq(posts.topicId, topicId), eq(postRevisions.status, "approved"))).orderBy(postRevisions.id);

const excerpts = (sources: Awaited<ReturnType<typeof approvedSources>>) => [...sources].sort((a, b) => a.author.localeCompare(b.author) || a.createdAt - b.createdAt).map(({ id, author, title, body }) => `[${id}] ${author}\n${title ? title + "\n" : ""}${body}`).join("\n\n");

export const sourceIds = (sources: { id: string }[]) => sources.map(({ id }) => id).sort();

export const workingDoc = (db: Reader, topicId: string) => db.query.finalDocuments.findFirst({
  where: and(eq(finalDocuments.topicId, topicId), inArray(finalDocuments.status, ["draft", "awaiting_signoff"])),
  orderBy: [desc(finalDocuments.version)],
});

export async function reviewState(db: Reader, doc: { id: string; contentHash: string }) {
  const votes = await db.select({ userId: users.id, name: users.name, decision: finalDocSignoffs.decision,
    note: finalDocSignoffs.note, contentHash: finalDocSignoffs.contentHash, createdAt: finalDocSignoffs.createdAt,
  }).from(finalDocSignoffs).innerJoin(users, eq(users.id, finalDocSignoffs.userId))
    .where(eq(finalDocSignoffs.finalDocumentId, doc.id)).orderBy(desc(finalDocSignoffs.createdAt));
  const voters = await db.query.users.findMany({ where: and(eq(users.role, "iftah_approver"), eq(users.isActive, true)) });
  return { ...quorum(voters, votes, doc.contentHash), votes };
}

export async function createFinalDraft(db: Db, actorId: string, topicId: string, ai: boolean) {
  const config = env();
  const now = Date.now();
  const id = randomUUID();
  const reserved = await db.transaction(async (tx) => {
    const actor = await tx.query.users.findFirst({ where: eq(users.id, actorId) });
    const topic = await tx.query.topics.findFirst({ where: eq(topics.id, topicId) });
    if (!can(actor ?? null, "finaldoc.generate_ai") || !topic || await workingDoc(tx, topicId)) return null;
    const sources = await approvedSources(tx, topicId);
    await tx.update(aiGenerations).set({ status: "failed", error: "expired" })
      .where(and(eq(aiGenerations.topicId, topicId), eq(aiGenerations.status, "running"), lt(aiGenerations.createdAt, now - 120000)));
    if (await tx.query.aiGenerations.findFirst({ where: and(eq(aiGenerations.topicId, topicId), eq(aiGenerations.status, "running")) })) return null;
    const [{ used }] = await tx.select({ used: count() }).from(aiGenerations)
      .where(gte(aiGenerations.createdAt, Math.floor(now / 86400000) * 86400000));
    const generate = ai && !!config.OPENROUTER_API_KEY && used < config.AI_DAILY_CAP;
    if (generate) await tx.insert(aiGenerations).values({ id, topicId, requestedBy: actorId, createdAt: now });
    return { topic, sources, generate };
  });
  if (!reserved) return false;
  const { topic, sources, generate } = reserved;
  try {
    const result = generate ? await modelDraft(config, topic.title, topic.question, sources) : null;
    return await db.transaction(async (tx) => {
      const actor = await tx.query.users.findFirst({ where: eq(users.id, actorId) });
      const revisions = sourceIds(sources);
      const current = sourceIds(await approvedSources(tx, topicId));
      const valid = can(actor ?? null, "finaldoc.generate_ai") && !await workingDoc(tx, topicId) && hash(revisions) === hash(current);
      if (generate) {
        const [claim] = await tx.update(aiGenerations).set({
          model: result?.model ?? null, status: valid && result ? "success" : "failed",
          error: valid ? result ? null : "provider_unavailable" : "draft_conflict", latencyMs: Date.now() - now,
        }).where(and(eq(aiGenerations.id, id), eq(aiGenerations.status, "running"))).returning({ id: aiGenerations.id });
        if (!claim) return false;
      }
      if (!valid) return false;
      const previous = await tx.query.finalDocuments.findFirst({ where: eq(finalDocuments.topicId, topicId), orderBy: [desc(finalDocuments.version)] });
      const sections = result?.sections ?? {
        title: topic.title, question: topic.question,
        evidences: excerpts(sources),
        consensus: "", ruling: "",
      };
      await tx.insert(finalDocuments).values({
        ...sections, id, topicId, version: (previous?.version ?? 0) + 1, generatedBy: actorId,
        sourceRevisionIds: revisions, sourceHash: hash(revisions), contentHash: hash(sections), aiModel: result?.model ?? null,
      });
      if (generate) await tx.update(aiGenerations).set({ finalDocumentId: id }).where(eq(aiGenerations.id, id));
      return true;
    });
  } finally {
    if (generate) await db.update(aiGenerations).set({ status: "failed", error: "interrupted" })
      .where(and(eq(aiGenerations.id, id), eq(aiGenerations.status, "running")));
  }
}

export const mutationInput = z.object({
  action: z.enum(["save", "submit", "approve", "object", "publish", "refresh"]),
  docId: z.string().min(1).max(64),
  expected: z.string().regex(/^[a-f0-9]{64}$/),
  note: z.string().trim().max(1000).optional(),
  sections: sectionsSchema.optional(),
});

export async function changeFinalDoc(db: Db, actorId: string, topicId: string, input: z.infer<typeof mutationInput>) {
  return db.transaction(async (tx) => {
    const actor = await tx.query.users.findFirst({ where: eq(users.id, actorId) }) ?? null;
    const doc = await workingDoc(tx, topicId);
    if (!doc || doc.id !== input.docId || doc.contentHash !== input.expected) return false;
    const { action, note, sections } = input;
    const now = Date.now();
    if (action === "approve" || action === "object") {
      if (doc.status !== "awaiting_signoff" || !can(actor, "finaldoc.signoff", { decision: action, reason: note })) return false;
      const state = await reviewState(tx, doc);
      await tx.insert(finalDocSignoffs).values({ id: randomUUID(), finalDocumentId: doc.id,
        userId: actorId, contentHash: doc.contentHash, decision: action, note,
        createdAt: Math.max(now, (state.votes[0]?.createdAt ?? 0) + 1),
      });
      return true;
    }
    let status: typeof topics.$inferSelect.status;
    if (action === "publish") {
      if (!can(actor, "finaldoc.submit") || doc.status !== "awaiting_signoff" ||
        !can(actor, "finaldoc.publish", await reviewState(tx, doc)) ||
        doc.sourceHash !== hash(sourceIds(await approvedSources(tx, topicId)))) return false;
      await tx.update(finalDocuments).set({ status: "superseded" }).where(and(eq(finalDocuments.topicId, topicId), eq(finalDocuments.status, "published")));
      await tx.update(finalDocuments).set({ status: "published", publishedAt: now, publishedBy: actorId, updatedAt: now }).where(eq(finalDocuments.id, doc.id));
      status = "finalized";
    } else {
      if (!can(actor, "finaldoc.edit")) return false;
      if (action === "refresh") {
        const sources = await approvedSources(tx, topicId);
        const ids = sourceIds(sources);
        if (doc.sourceHash === hash(ids)) return false;
        const evidences = excerpts(sources);
        await tx.update(finalDocuments).set({
          evidences, sourceRevisionIds: ids, sourceHash: hash(ids), contentHash: hash([doc.contentHash, ids, evidences]),
          status: "draft", updatedAt: now,
        }).where(eq(finalDocuments.id, doc.id));
      } else {
        if (!sections) return false;
        const changed = Object.keys(fields).some((key) => sections[key as keyof typeof fields] !== doc[key as keyof typeof fields]);
        if (action === "submit" && doc.sourceHash !== hash(sourceIds(await approvedSources(tx, topicId)))) return false;
        const contentHash = changed ? hash([doc.contentHash, sections]) : doc.contentHash;
        await tx.update(finalDocuments).set({ ...sections, contentHash, updatedAt: now,
          status: action === "submit" ? "awaiting_signoff" : "draft",
        }).where(eq(finalDocuments.id, doc.id));
      }
      const published = await tx.query.finalDocuments.findFirst({ where: and(eq(finalDocuments.topicId, topicId), eq(finalDocuments.status, "published")) });
      status = action === "submit" ? "awaiting_signoff" : published ? "finalized" : "active";
    }
    await tx.update(topics).set({ status, lastActivityAt: sql`max(${topics.lastActivityAt}, ${now})`,
      ...(action === "publish" ? { finalizedAt: now } : {}),
    }).where(eq(topics.id, topicId));
    return true;
  });
}
