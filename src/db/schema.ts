/**
 * Tahqiqaat — Drizzle ORM schema for Turso (libSQL / SQLite).
 *
 * Conventions
 * - IDs: text, generated in app code with crypto.randomUUID().
 * - Times: integer milliseconds since epoch (Date.now()).
 * - Enums: text({ enum }) for TS types + CHECK constraints for the DB.
 * - Revisions and approval events are append-only; never UPDATE their content.
 *
 * Discussion model (GitHub issue style):
 *   topic (issue + opening post `question`)
 *     └─ posts kind='paper'   (timeline comments)
 *          └─ posts kind='remark' (open to all; replies may nest: parent_post_id = paper or remark)
 *             Approval gates ONLY inclusion in the AI Final Doc, not visibility.
 *   Every edit = new post_revisions row (status pending). The approved
 *   snapshot stays in posts.approved_revision_id until a newer one is approved.
 */
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

// ── Enums (single source; reuse in app code) ────────────────────────
export const ROLES = ["super_admin", "iftah_approver", "board_member"] as const;
export const DEPARTMENTS = ["fiqh", "tafseer", "hadith", "aqidah"] as const;
export const TOPIC_STATUS = ["active", "awaiting_signoff", "finalized"] as const;
export const POST_KINDS = ["paper", "remark"] as const;
export const REVISION_STATUS = ["pending", "approved", "declined"] as const;
export const APPROVAL_DECISIONS = ["approved", "declined", "revoked"] as const;
export const ATTACHMENT_MIME = ["image/webp", "application/pdf"] as const;
export const FINAL_DOC_STATUS = ["draft", "awaiting_signoff", "published", "superseded"] as const;
export const SIGNOFF_DECISIONS = ["approve", "object"] as const;
export const AI_GEN_STATUS = ["running", "success", "rate_limited", "failed"] as const;

/** Hard cap per stored file (client compresses to this; server re-checks). */
export const MAX_ATTACHMENT_BYTES = 153_600; // 150 KB

const now = sql`(cast(unixepoch('subsec') * 1000 as integer))`;
const id = () => text("id").primaryKey();
const createdAt = () => integer("created_at").notNull().default(now);
const inList = (vals: readonly string[]) => sql.raw(vals.map((v) => `'${v}'`).join(", "));

// ── users ───────────────────────────────────────────────────────────
export const users = sqliteTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    /** E.164, e.g. +8801712345678 (Bangla digits normalized before insert). */
    phone: text("phone").notNull(),
    /** argon2id hash of the 4/6-digit PIN. Never log. */
    pinHash: text("pin_hash").notNull(),
    role: text("role", { enum: ROLES }).notNull().default("board_member"),
    /** Head of Board: their Final Doc sign-off alone is decisive. */
    isBoardHead: integer("is_board_head", { mode: "boolean" }).notNull().default(false),
    mustChangePin: integer("must_change_pin", { mode: "boolean" }).notNull().default(true),
    failedPinAttempts: integer("failed_pin_attempts").notNull().default(0),
    lockedUntil: integer("locked_until"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdBy: text("created_by").references((): AnySQLiteColumn => users.id),
    createdAt: createdAt(),
    updatedAt: integer("updated_at").notNull().default(now),
  },
  (t) => [
    uniqueIndex("users_phone_uq").on(t.phone),
    check("users_role_ck", sql`${t.role} in (${inList(ROLES)})`),
    // E.164: '+', non-zero first digit, digits only, 8-16 chars total.
    check(
      "users_phone_ck",
      sql`${t.phone} glob '+[1-9]*' and substr(${t.phone}, 2) not glob '*[^0-9]*' and length(${t.phone}) between 8 and 16`,
    ),
    // Only an Iftah Approver can be Head of Board.
    check("users_head_ck", sql`${t.isBoardHead} = 0 or ${t.role} = 'iftah_approver'`),
  ],
);

// ── sessions ────────────────────────────────────────────────────────
export const sessions = sqliteTable(
  "sessions",
  {
    /** sha256(hex) of the random cookie token — the raw token is never stored. */
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_exp_idx").on(t.expiresAt)],
);

// ── topics (the "issue") ────────────────────────────────────────────
export const topics = sqliteTable(
  "topics",
  {
    id: id(),
    department: text("department", { enum: DEPARTMENTS }).notNull(),
    title: text("title").notNull(),
    /** Mas'alah — the opening post body. */
    question: text("question").notNull(),
    status: text("status", { enum: TOPIC_STATUS }).notNull().default("active"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    /** Bumped on any new topic/paper/revision/remark/approval/publish. Feed sort key. */
    lastActivityAt: integer("last_activity_at").notNull().default(now),
    finalizedAt: integer("finalized_at"),
    createdAt: createdAt(),
    updatedAt: integer("updated_at").notNull().default(now),
  },
  (t) => [
    index("topics_feed_idx").on(t.lastActivityAt),
    index("topics_status_feed_idx").on(t.status, t.lastActivityAt),
    check("topics_dept_ck", sql`${t.department} in (${inList(DEPARTMENTS)})`),
    check("topics_status_ck", sql`${t.status} in (${inList(TOPIC_STATUS)})`),
    check("topics_title_ck", sql`length(trim(${t.title})) > 0`),
  ],
);

// ── posts (papers + remarks) ────────────────────────────────────────
export const posts = sqliteTable(
  "posts",
  {
    id: id(),
    kind: text("kind", { enum: POST_KINDS }).notNull(),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id),
    /** Remarks only: the paper OR remark they reply to (nested conversation; UI indents to depth 3 then flattens). */
    parentPostId: text("parent_post_id").references((): AnySQLiteColumn => posts.id),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id),
    /** Latest revision (what readers see first). Set right after the first revision insert. */
    currentRevisionId: text("current_revision_id").references(
      (): AnySQLiteColumn => postRevisions.id,
    ),
    /** Last Iftah-approved revision; the only one AI / Final Doc may use. */
    approvedRevisionId: text("approved_revision_id").references(
      (): AnySQLiteColumn => postRevisions.id,
    ),
    createdAt: createdAt(),
    updatedAt: integer("updated_at").notNull().default(now),
  },
  (t) => [
    index("posts_topic_idx").on(t.topicId, t.kind, t.createdAt),
    index("posts_parent_idx").on(t.parentPostId, t.createdAt),
    index("posts_author_idx").on(t.authorId),
    check("posts_kind_ck", sql`${t.kind} in (${inList(POST_KINDS)})`),
    check(
      "posts_parent_ck",
      sql`(${t.kind} = 'paper' and ${t.parentPostId} is null) or (${t.kind} = 'remark' and ${t.parentPostId} is not null)`,
    ),
  ],
);

// ── post_revisions (immutable) ──────────────────────────────────────
export const postRevisions = sqliteTable(
  "post_revisions",
  {
    id: id(),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id),
    revNo: integer("rev_no").notNull(),
    /** Papers only. */
    title: text("title"),
    body: text("body").notNull(),
    /** Derived from the latest approval_event; updated with a guarded UPDATE ... WHERE status = ?. */
    status: text("status", { enum: REVISION_STATUS }).notNull().default("pending"),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("post_revisions_post_rev_uq").on(t.postId, t.revNo),
    index("post_revisions_status_idx").on(t.status),
    check("post_revisions_status_ck", sql`${t.status} in (${inList(REVISION_STATUS)})`),
    check("post_revisions_body_ck", sql`length(trim(${t.body})) > 0`),
    check("post_revisions_rev_ck", sql`${t.revNo} >= 1`),
  ],
);

// ── attachments (R2 objects, per revision) ──────────────────────────
export const attachments = sqliteTable(
  "attachments",
  {
    id: id(),
    revisionId: text("revision_id")
      .notNull()
      .references(() => postRevisions.id),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => users.id),
    /** e.g. u/<userId>/<uuid>.webp — server-generated, never client-chosen. */
    r2Key: text("r2_key").notNull(),
    mime: text("mime", { enum: ATTACHMENT_MIME }).notNull(),
    bytes: integer("bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    pageCount: integer("page_count"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    // New revisions carry rows forward with the same r2_key, so unique per revision only.
    uniqueIndex("attachments_rev_key_uq").on(t.revisionId, t.r2Key),
    index("attachments_key_idx").on(t.r2Key),
    check("attachments_mime_ck", sql`${t.mime} in (${inList(ATTACHMENT_MIME)})`),
    check("attachments_bytes_ck", sql`${t.bytes} > 0 and ${t.bytes} <= ${sql.raw(String(MAX_ATTACHMENT_BYTES))}`),
  ],
);

// ── approval_events (append-only Iftah audit trail) ─────────────────
export const approvalEvents = sqliteTable(
  "approval_events",
  {
    id: id(),
    revisionId: text("revision_id")
      .notNull()
      .references(() => postRevisions.id),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id),
    decision: text("decision", { enum: APPROVAL_DECISIONS }).notNull(),
    /** Mandatory for declined / revoked. */
    reason: text("reason"),
    decidedBy: text("decided_by")
      .notNull()
      .references(() => users.id),
    decidedAt: integer("decided_at").notNull().default(now),
  },
  (t) => [
    index("approval_events_rev_idx").on(t.revisionId, t.decidedAt),
    index("approval_events_post_idx").on(t.postId, t.decidedAt),
    check("approval_events_decision_ck", sql`${t.decision} in (${inList(APPROVAL_DECISIONS)})`),
    check(
      "approval_events_reason_ck",
      sql`${t.decision} = 'approved' or length(trim(coalesce(${t.reason}, ''))) > 0`,
    ),
  ],
);

// ── final_documents (versioned Final Fatwa / Research Doc) ──────────
export const finalDocuments = sqliteTable(
  "final_documents",
  {
    id: id(),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id),
    version: integer("version").notNull(),
    status: text("status", { enum: FINAL_DOC_STATUS }).notNull().default("draft"),
    title: text("title").notNull(),
    question: text("question").notNull(),
    evidences: text("evidences").notNull(),
    consensus: text("consensus").notNull(),
    ruling: text("ruling").notNull(),
    /** JSON array of post_revisions.id the doc was built from (approved only). */
    sourceRevisionIds: text("source_revision_ids", { mode: "json" }).$type<string[]>().notNull(),
    /** sha256 of sorted approved revision ids at generation time → stale detection. */
    sourceHash: text("source_hash").notNull(),
    /** sha256 of the five content fields; sign-offs are bound to it. */
    contentHash: text("content_hash").notNull(),
    /** null = composed manually (AI fallback). */
    aiModel: text("ai_model"),
    generatedBy: text("generated_by")
      .notNull()
      .references(() => users.id),
    publishedBy: text("published_by").references(() => users.id),
    publishedAt: integer("published_at"),
    createdAt: createdAt(),
    updatedAt: integer("updated_at").notNull().default(now),
  },
  (t) => [
    uniqueIndex("final_documents_topic_ver_uq").on(t.topicId, t.version),
    // At most one live published doc per topic.
    uniqueIndex("final_documents_one_published_uq")
      .on(t.topicId)
      .where(sql`${t.status} = 'published'`),
    check("final_documents_status_ck", sql`${t.status} in (${inList(FINAL_DOC_STATUS)})`),
    check(
      "final_documents_published_ck",
      sql`${t.status} not in ('published', 'superseded') or (${t.publishedBy} is not null and ${t.publishedAt} is not null)`,
    ),
  ],
);

// ── final_doc_signoffs (append-only; latest row per user is effective) ──
// Effective decision of a user = their newest row for the document.
//  - 'approve' counts only if content_hash = final_documents.content_hash
//    (any edit resets approvals).
//  - 'object' BLOCKS publish regardless of hash (an edit never silently
//    clears an objection) until that same user later records 'approve'
//    (with or without a doc edit).
export const finalDocSignoffs = sqliteTable(
  "final_doc_signoffs",
  {
    id: id(),
    finalDocumentId: text("final_document_id")
      .notNull()
      .references(() => finalDocuments.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    /** Hash of the doc content the user saw when deciding. */
    contentHash: text("content_hash").notNull(),
    decision: text("decision", { enum: SIGNOFF_DECISIONS }).notNull(),
    /** Required for 'object' (what must change). Optional for 'approve'. */
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("final_doc_signoffs_doc_user_idx").on(t.finalDocumentId, t.userId, t.createdAt),
    check("final_doc_signoffs_decision_ck", sql`${t.decision} in (${inList(SIGNOFF_DECISIONS)})`),
    check(
      "final_doc_signoffs_note_ck",
      sql`${t.decision} = 'approve' or length(trim(coalesce(${t.note}, ''))) > 0`,
    ),
  ],
);

// ── ai_generations (lock, daily cap, debugging) ─────────────────────
export const aiGenerations = sqliteTable(
  "ai_generations",
  {
    id: id(),
    topicId: text("topic_id")
      .notNull()
      .references(() => topics.id),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => users.id),
    model: text("model"),
    status: text("status", { enum: AI_GEN_STATUS }).notNull().default("running"),
    /** Short provider error code/message; never prompt text or API keys. */
    error: text("error"),
    latencyMs: integer("latency_ms"),
    finalDocumentId: text("final_document_id").references(() => finalDocuments.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("ai_generations_topic_idx").on(t.topicId, t.createdAt),
    index("ai_generations_day_idx").on(t.createdAt),
    // One running generation per topic (race-safe lock).
    uniqueIndex("ai_generations_one_running_uq")
      .on(t.topicId)
      .where(sql`${t.status} = 'running'`),
    check("ai_generations_status_ck", sql`${t.status} in (${inList(AI_GEN_STATUS)})`),
  ],
);

export type User = typeof users.$inferSelect;
export type Topic = typeof topics.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type PostRevision = typeof postRevisions.$inferSelect;
export type Attachment = typeof attachments.$inferSelect;
export type ApprovalEvent = typeof approvalEvents.$inferSelect;
export type FinalDocument = typeof finalDocuments.$inferSelect;
export type FinalDocSignoff = typeof finalDocSignoffs.$inferSelect;
export type AiGeneration = typeof aiGenerations.$inferSelect;
