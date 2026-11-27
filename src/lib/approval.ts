import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { getDb } from "@/db/client";
import { APPROVAL_DECISIONS, approvalEvents, postRevisions, posts, topics, users } from "@/db/schema";
import { can } from "./authz";

export const reviewInput = z.object({
  revisionId: z.string().min(1).max(64),
  decision: z.enum(APPROVAL_DECISIONS),
  reason: z.string().trim().max(1000).optional(),
});

export async function decideRevision(db: Awaited<ReturnType<typeof getDb>>, actorId: string, input: z.input<typeof reviewInput>) {
  const parsed = reviewInput.safeParse(input);
  if (!parsed.success) return 400;
  const { revisionId, decision, reason } = parsed.data;
  if (decision !== "approved" && !reason) return 400;
  const action = decision === "approved" ? "revision.approve" : decision === "declined" ? "revision.decline" : "revision.revoke";

  for (let attempt = 0; ; attempt++) {
    try {
      return await db.transaction(async (tx) => {
        const actor = await tx.query.users.findFirst({ where: eq(users.id, actorId) });
        const [row] = await tx.select({ post: posts, revision: postRevisions })
          .from(postRevisions).innerJoin(posts, eq(posts.id, postRevisions.postId)).where(eq(postRevisions.id, revisionId));
        if (!row) return 404;
        const { post, revision } = row;
        if (!can(actor ?? null, action, { authorId: post.authorId, reason })) return 403;

        const revoke = decision === "revoked";
        const effective = post.approvedRevisionId === revisionId;
        if (revoke ? revision.status === "pending" || (post.currentRevisionId !== revisionId && !effective) :
          post.currentRevisionId !== revisionId || revision.status !== "pending") return 409;

        const [updated] = await tx.update(postRevisions).set({ status: revoke ? "pending" : decision })
          .where(and(eq(postRevisions.id, revisionId), eq(postRevisions.status, revision.status)))
          .returning({ id: postRevisions.id });
        if (!updated) return 409;

        if (decision === "approved" || (revoke && effective)) {
          const previous = revoke ? await tx.query.postRevisions.findFirst({
            where: and(eq(postRevisions.postId, post.id), eq(postRevisions.status, "approved")),
            orderBy: [desc(postRevisions.revNo)],
          }) : undefined;
          await tx.update(posts).set({ approvedRevisionId: revoke ? previous?.id ?? null : revisionId }).where(eq(posts.id, post.id));
        }
        const now = Date.now();
        await tx.insert(approvalEvents).values({
          id: randomUUID(), revisionId, postId: post.id, decision, reason: revoke || decision === "declined" ? reason : null,
          decidedBy: actorId, decidedAt: now,
        });
        await tx.update(topics).set({ lastActivityAt: sql`max(${topics.lastActivityAt}, ${now})` }).where(eq(topics.id, post.topicId));
        return 200;
      });
    } catch (error) {
      if (attempt >= 4 || !(error instanceof Error) || !("code" in error) || error.code !== "SQLITE_BUSY") throw error;
      await new Promise((resolve) => setTimeout(resolve, 15 * (attempt + 1)));
    }
  }
}
