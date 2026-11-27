import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import type { getDb } from "@/db/client";
import { DEPARTMENTS, posts, topics, TOPIC_STATUS } from "@/db/schema";

export function parseFeed(params: Record<string, string | string[] | undefined>) {
  const status = TOPIC_STATUS.find((value) => value === params.status);
  const department = DEPARTMENTS.find((value) => value === params.department);
  const match = typeof params.after === "string" && /^(\d{1,15})\.([a-zA-Z0-9_-]{1,64})$/.exec(params.after);
  return { status, department, cursor: match ? { time: Number(match[1]), id: match[2] } : null };
}

const pageSize = 20;

export async function readFeed(db: Awaited<ReturnType<typeof getDb>>, filters: ReturnType<typeof parseFeed>) {
  const { status, department, cursor } = filters;
  const rows = await db.select({
    id: topics.id,
    title: topics.title,
    department: topics.department,
    status: topics.status,
    lastActivityAt: topics.lastActivityAt,
    paperCount: sql<number>`(select count(*) from ${posts} where posts.topic_id = topics.id and posts.kind = 'paper')`,
    remarkCount: sql<number>`(select count(*) from ${posts} where posts.topic_id = topics.id and posts.kind = 'remark')`,
    approvedCount: sql<number>`(select count(*) from ${posts} where posts.topic_id = topics.id and posts.approved_revision_id is not null)`,
  }).from(topics).where(and(
    status ? eq(topics.status, status) : undefined,
    department ? eq(topics.department, department) : undefined,
    cursor ? or(lt(topics.lastActivityAt, cursor.time),
      and(eq(topics.lastActivityAt, cursor.time), lt(topics.id, cursor.id))) : undefined,
  )).orderBy(desc(topics.lastActivityAt), desc(topics.id)).limit(pageSize + 1);

  const items = rows.slice(0, pageSize);
  const last = items.at(-1);
  return { items, readAt: Date.now(), next: rows.length > pageSize && last ? `${last.lastActivityAt}.${last.id}` : undefined };
}
