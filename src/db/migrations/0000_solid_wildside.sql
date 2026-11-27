CREATE TABLE `ai_generations` (
	`id` text PRIMARY KEY NOT NULL,
	`topic_id` text NOT NULL,
	`requested_by` text NOT NULL,
	`model` text,
	`status` text DEFAULT 'running' NOT NULL,
	`error` text,
	`latency_ms` integer,
	`final_document_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`final_document_id`) REFERENCES `final_documents`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ai_generations_status_ck" CHECK("ai_generations"."status" in ('running', 'success', 'rate_limited', 'failed'))
);
--> statement-breakpoint
CREATE INDEX `ai_generations_topic_idx` ON `ai_generations` (`topic_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ai_generations_day_idx` ON `ai_generations` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `ai_generations_one_running_uq` ON `ai_generations` (`topic_id`) WHERE "ai_generations"."status" = 'running';--> statement-breakpoint
CREATE TABLE `approval_events` (
	`id` text PRIMARY KEY NOT NULL,
	`revision_id` text NOT NULL,
	`post_id` text NOT NULL,
	`decision` text NOT NULL,
	`reason` text,
	`decided_by` text NOT NULL,
	`decided_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`revision_id`) REFERENCES `post_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`decided_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "approval_events_decision_ck" CHECK("approval_events"."decision" in ('approved', 'declined', 'revoked')),
	CONSTRAINT "approval_events_reason_ck" CHECK("approval_events"."decision" = 'approved' or length(trim(coalesce("approval_events"."reason", ''))) > 0)
);
--> statement-breakpoint
CREATE INDEX `approval_events_rev_idx` ON `approval_events` (`revision_id`,`decided_at`);--> statement-breakpoint
CREATE INDEX `approval_events_post_idx` ON `approval_events` (`post_id`,`decided_at`);--> statement-breakpoint
CREATE TABLE `attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`revision_id` text NOT NULL,
	`uploaded_by` text NOT NULL,
	`r2_key` text NOT NULL,
	`mime` text NOT NULL,
	`bytes` integer NOT NULL,
	`width` integer,
	`height` integer,
	`page_count` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`revision_id`) REFERENCES `post_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "attachments_mime_ck" CHECK("attachments"."mime" in ('image/webp', 'application/pdf')),
	CONSTRAINT "attachments_bytes_ck" CHECK("attachments"."bytes" > 0 and "attachments"."bytes" <= 153600)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `attachments_rev_key_uq` ON `attachments` (`revision_id`,`r2_key`);--> statement-breakpoint
CREATE INDEX `attachments_key_idx` ON `attachments` (`r2_key`);--> statement-breakpoint
CREATE TABLE `final_doc_signoffs` (
	`id` text PRIMARY KEY NOT NULL,
	`final_document_id` text NOT NULL,
	`user_id` text NOT NULL,
	`content_hash` text NOT NULL,
	`decision` text NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`final_document_id`) REFERENCES `final_documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "final_doc_signoffs_decision_ck" CHECK("final_doc_signoffs"."decision" in ('approve', 'object')),
	CONSTRAINT "final_doc_signoffs_note_ck" CHECK("final_doc_signoffs"."decision" = 'approve' or length(trim(coalesce("final_doc_signoffs"."note", ''))) > 0)
);
--> statement-breakpoint
CREATE INDEX `final_doc_signoffs_doc_user_idx` ON `final_doc_signoffs` (`final_document_id`,`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `final_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`topic_id` text NOT NULL,
	`version` integer NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`title` text NOT NULL,
	`question` text NOT NULL,
	`evidences` text NOT NULL,
	`consensus` text NOT NULL,
	`ruling` text NOT NULL,
	`source_revision_ids` text NOT NULL,
	`source_hash` text NOT NULL,
	`content_hash` text NOT NULL,
	`ai_model` text,
	`generated_by` text NOT NULL,
	`published_by` text,
	`published_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`generated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`published_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "final_documents_status_ck" CHECK("final_documents"."status" in ('draft', 'awaiting_signoff', 'published', 'superseded')),
	CONSTRAINT "final_documents_published_ck" CHECK("final_documents"."status" not in ('published', 'superseded') or ("final_documents"."published_by" is not null and "final_documents"."published_at" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `final_documents_topic_ver_uq` ON `final_documents` (`topic_id`,`version`);--> statement-breakpoint
CREATE UNIQUE INDEX `final_documents_one_published_uq` ON `final_documents` (`topic_id`) WHERE "final_documents"."status" = 'published';--> statement-breakpoint
CREATE TABLE `post_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`rev_no` integer NOT NULL,
	`title` text,
	`body` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_by` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "post_revisions_status_ck" CHECK("post_revisions"."status" in ('pending', 'approved', 'declined')),
	CONSTRAINT "post_revisions_body_ck" CHECK(length(trim("post_revisions"."body")) > 0),
	CONSTRAINT "post_revisions_rev_ck" CHECK("post_revisions"."rev_no" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `post_revisions_post_rev_uq` ON `post_revisions` (`post_id`,`rev_no`);--> statement-breakpoint
CREATE INDEX `post_revisions_status_idx` ON `post_revisions` (`status`);--> statement-breakpoint
CREATE TABLE `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`topic_id` text NOT NULL,
	`parent_post_id` text,
	`author_id` text NOT NULL,
	`current_revision_id` text,
	`approved_revision_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`parent_post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`current_revision_id`) REFERENCES `post_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`approved_revision_id`) REFERENCES `post_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "posts_kind_ck" CHECK("posts"."kind" in ('paper', 'remark')),
	CONSTRAINT "posts_parent_ck" CHECK(("posts"."kind" = 'paper' and "posts"."parent_post_id" is null) or ("posts"."kind" = 'remark' and "posts"."parent_post_id" is not null))
);
--> statement-breakpoint
CREATE INDEX `posts_topic_idx` ON `posts` (`topic_id`,`kind`,`created_at`);--> statement-breakpoint
CREATE INDEX `posts_parent_idx` ON `posts` (`parent_post_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `posts_author_idx` ON `posts` (`author_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`user_agent` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_exp_idx` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `topics` (
	`id` text PRIMARY KEY NOT NULL,
	`department` text NOT NULL,
	`title` text NOT NULL,
	`question` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_by` text NOT NULL,
	`last_activity_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`finalized_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "topics_dept_ck" CHECK("topics"."department" in ('fiqh', 'tafseer', 'hadith', 'aqidah')),
	CONSTRAINT "topics_status_ck" CHECK("topics"."status" in ('active', 'awaiting_signoff', 'finalized')),
	CONSTRAINT "topics_title_ck" CHECK(length(trim("topics"."title")) > 0)
);
--> statement-breakpoint
CREATE INDEX `topics_feed_idx` ON `topics` (`last_activity_at`);--> statement-breakpoint
CREATE INDEX `topics_status_feed_idx` ON `topics` (`status`,`last_activity_at`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`pin_hash` text NOT NULL,
	`role` text DEFAULT 'board_member' NOT NULL,
	`is_board_head` integer DEFAULT false NOT NULL,
	`must_change_pin` integer DEFAULT true NOT NULL,
	`failed_pin_attempts` integer DEFAULT 0 NOT NULL,
	`locked_until` integer,
	`is_active` integer DEFAULT true NOT NULL,
	`created_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "users_role_ck" CHECK("users"."role" in ('super_admin', 'iftah_approver', 'board_member')),
	CONSTRAINT "users_phone_ck" CHECK("users"."phone" glob '+[1-9]*' and substr("users"."phone", 2) not glob '*[^0-9]*' and length("users"."phone") between 8 and 16),
	CONSTRAINT "users_head_ck" CHECK("users"."is_board_head" = 0 or "users"."role" = 'iftah_approver')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_phone_uq` ON `users` (`phone`);