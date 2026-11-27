import Link from "next/link";
import { notFound } from "next/navigation";
import { MixedText } from "@/components/mixed-text";
import { getDb } from "@/db/client";
import { can } from "@/lib/authz";
import { approvedSources, sourceIds, workingDoc } from "@/lib/final-doc";
import { hash } from "@/lib/final-ai";
import { isArabicBlock } from "@/lib/bidi";
import { requireUser } from "@/lib/session";
import { departmentLabels, statusLabels } from "@/lib/topic-labels";
import { readWorkspace, type WorkspaceEntry } from "@/lib/workspace";
import { AttachmentView } from "./attachments";
import { Composer } from "./composer";
import { Review } from "./review";
import { Scholars, type Scholar } from "./scholars";

const statuses = { approved: "ইফতা অনুমোদিত", pending: "অনুমোদনের অপেক্ষায়", declined: "প্রত্যাখ্যাত" };
const roles = { board_member: "বোর্ড সদস্য", iftah_approver: "ইফতা অনুমোদক", super_admin: "প্রধান প্রশাসক" };
const events = { approved: "অনুমোদন করেছেন", declined: "প্রত্যাখ্যান করেছেন", revoked: "অনুমোদন প্রত্যাহার করেছেন", edited: "সম্পাদনা করেছেন", published: "চূড়ান্ত ফতোয়া প্রকাশিত" };
const number = new Intl.NumberFormat("bn-BD");
const date = new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });

function Text({ value }: { value: string }) {
  return <div className="grid gap-2 break-words">{value.split(/\n/).map((line, i) =>
    <p key={i} dir="auto" className={isArabicBlock(line) ? "ar" : "whitespace-pre-wrap"}><MixedText text={line || "\u00a0"} /></p>
  )}</div>;
}

export default async function TopicPage({ params }: PageProps<"/t/[id]">) {
  const user = await requireUser();
  if (!can(user, "topic.read")) notFound();
  const { id } = await params;
  const db = await getDb();
  const workspace = await readWorkspace(db, id);
  if (!workspace) notFound();
  const { topic, entries, timeline, published, attachmentsByRevision } = workspace;
  const finalAdmin = can(user, "finaldoc.edit");
  const canSign = can(user, "finaldoc.signoff", { decision: "approve" });
  const finalReview = canSign && (await workingDoc(db, id))?.status === "awaiting_signoff";
  const publishedStale = finalAdmin && published && published.sourceHash !== hash(sourceIds(await approvedSources(db, id)));
  const children = new Map<string, WorkspaceEntry[]>();
  const contributors = new Map<string, Scholar>();
  const papers = entries.filter(({ post }) => post.kind === "paper");
  const revisionNumbers = new Map(entries.flatMap(({ revisions }) => revisions.map(({ id, revNo }) => [id, revNo] as const)));
  const latest = new Map<string, (typeof timeline)[number]>();
  for (const event of timeline) if (event.kind !== "edited" && event.revisionId) latest.set(event.revisionId, event);
  for (const entry of entries) {
    const parent = entry.post.parentPostId;
    if (parent) {
      const siblings = children.get(parent) ?? [];
      siblings.push(entry);
      children.set(parent, siblings);
    }
    if (entry.post.kind !== "paper") continue;
    const scholar = contributors.get(entry.post.authorId) ?? { id: entry.post.authorId, name: entry.author, papers: [] };
    const revision = entry.revisions.at(-1)!;
    scholar.papers.push({ id: entry.post.id, title: revision.title ?? "গবেষণাপত্র", status: statuses[revision.status] });
    contributors.set(scholar.id, scholar);
  }

  function postCard(entry: WorkspaceEntry, depth = 0, parent?: WorkspaceEntry) {
    const { post, revisions, author, role } = entry;
    const revision = revisions.at(-1)!;
    const paper = post.kind === "paper";
    const decision = latest.get(revision.id);
    return <article key={post.id} id={paper ? `paper-${post.id}` : `remark-${post.id}`}
      className={`scroll-mt-4 min-w-0 rounded-lg border bg-white p-3 sm:p-4 ${paper ? "" : "mt-2"}`}
      style={paper ? undefined : { marginInlineStart: `${Math.min(depth - 1, 3) * 0.5}rem` }}>
      {depth > 3 && parent && <p className="mb-1 text-sm text-ink-soft">{parent.author}–এর মন্তব্যের জবাব · <MixedText text={parent.revisions.at(-1)!.body.slice(0, 120)} /></p>}
      <header className="mb-3 border-b pb-2">
        {paper && <h2 dir="auto" className="break-words text-xl font-bold"><MixedText text={revision.title ?? "গবেষণাপত্র"} /></h2>}
        <p className="break-words text-sm text-ink-soft">{author} · {roles[role]} · {date.format(post.createdAt)}</p>
        <p className="text-sm font-bold">{statuses[revision.status]}
          {revision.status !== "pending" && decision ? ` · ${decision.name} · ${date.format(decision.at)}` : ""}
        </p>
        {revision.status === "declined" && decision?.reason && <p className="break-words text-sm">{decision.reason}</p>}
        {post.approvedRevisionId && post.approvedRevisionId !== revision.id &&
          <p className="text-sm">আগের অনুমোদিত সংস্করণ বহাল আছে।</p>}
      </header>
      <Text value={revision.body} />
      {can(user, "revision.approve", { authorId: post.authorId }) && <Review revisionId={revision.id} status={revision.status} version={revision.revNo} />}
      {post.approvedRevisionId && post.approvedRevisionId !== revision.id && can(user, "revision.approve", { authorId: post.authorId }) && <details>
        <summary className="min-h-12 cursor-pointer py-3 underline">আগের অনুমোদিত সংস্করণের সিদ্ধান্ত</summary>
        <Review revisionId={post.approvedRevisionId} status="approved" version={revisions.find(({ id }) => id === post.approvedRevisionId)?.revNo ?? 0} />
      </details>}
      {attachmentsByRevision.get(revision.id)?.map((file) => <AttachmentView key={file.id} {...file} />)}
      {revisions.length > 1 && <details className="mt-3">
        <summary className="min-h-12 cursor-pointer py-3 font-bold">সম্পাদিত · সংস্করণ ইতিহাস</summary>
        <ol className="grid gap-2">{revisions.map((version, i) => {
          const before = revisions[i - 1];
          const beforeLines = before?.body.split("\n") ?? [];
          const afterLines = version.body.split("\n");
          const changes = before ? [...beforeLines.filter((line, index) => line !== afterLines[index]).map((line) => "− " + line),
            ...afterLines.filter((line, index) => line !== beforeLines[index]).map((line) => "+ " + line)] : [];
          return <li key={version.id} className="rounded border p-2">
            <p className="font-bold">সংস্করণ {version.revNo} · {statuses[version.status]} · {date.format(version.createdAt)}</p>
            {version.title && <p dir="auto"><MixedText text={version.title} /></p>}
            <Text value={changes.length ? changes.join("\n") : version.body} />
            {version.id !== revision.id && attachmentsByRevision.get(version.id)?.map((file) => <AttachmentView key={file.id} {...file} />)}
          </li>;
        })}</ol>
      </details>}
      <details className="mt-2">
        <summary className="min-h-12 cursor-pointer py-3 underline">জবাব দিন</summary>
        <Composer topicId={id} userId={user.id} parentId={post.id} quote={revision.body} />
      </details>
      {can(user, "post.edit (new revision)", { authorId: post.authorId }) && <details>
        <summary className="min-h-12 cursor-pointer py-3 underline">সম্পাদনা করুন</summary>
        <Composer topicId={id} userId={user.id} postId={post.id} revision={revision} paper={paper} carried={attachmentsByRevision.get(revision.id)?.length ?? 0} />
      </details>}
    </article>;
  }

  function replies(paper: WorkspaceEntry) {
    const stack = (children.get(paper.post.id) ?? []).map((entry) => ({ entry, depth: 1, parent: paper })).reverse();
    const seen = new Set<string>();
    const items = [];
    while (stack.length) {
      const { entry, depth, parent } = stack.pop()!;
      if (seen.has(entry.post.id)) continue;
      seen.add(entry.post.id);
      items.push(postCard(entry, depth, parent));
      const nested = children.get(entry.post.id) ?? [];
      for (let i = nested.length - 1; i >= 0; i--) stack.push({ entry: nested[i], depth: depth + 1, parent: entry });
    }
    return <>{items.slice(0, 3)}{items.length > 3 && <details>
      <summary className="min-h-12 cursor-pointer py-3 underline">আরও দেখুন</summary>{items.slice(3)}
    </details>}</>;
  }

  return <main className="mx-auto max-w-6xl px-4 pb-8">
    <Link href="/" className="inline-flex min-h-12 items-center underline">টপিক তালিকা</Link>
    <header className="mb-4 rounded-lg border bg-white p-4">
      <p className="text-sm font-bold">{departmentLabels[topic.department]} · {statusLabels[topic.status]} · {date.format(topic.lastActivityAt)}</p>
      <h1 dir="auto" className="my-2 break-words text-2xl font-bold"><MixedText text={topic.title} /></h1>
      {publishedStale && <p role="status">নতুন অনুমোদিত তথ্য — চূড়ান্ত ফতোয়া পুনরায় তৈরি করুন।</p>}
      {(finalAdmin || finalReview) && <Link className="my-2 inline-flex min-h-12 items-center px-3 underline" href={`/t/${id}/final`}>{finalAdmin ? "চূড়ান্ত ফতোয়া পরিচালনা" : "চূড়ান্ত ফতোয়ায় স্বাক্ষর"}</Link>}
      {published && <Link className="my-2 inline-flex min-h-12 items-center rounded bg-emerald-900 px-3 text-white" href={`/f/${id}`}>চূড়ান্ত ফতোয়া / Final Doc</Link>}
      <p className="mb-2 text-sm text-ink-soft">{number.format(papers.length)} গবেষণাপত্র · {number.format(entries.length - papers.length)} মন্তব্য</p>
      <Text value={topic.question} />
    </header>
    <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <Scholars scholars={[...contributors.values()]} />
      <section aria-label="গবেষণাপত্র ও আলোচনা" className="min-w-0 space-y-4">
        {papers.length === 0 && <p>এখনও গবেষণাপত্র জমা হয়নি।</p>}
        {papers.map((paper) => <section key={paper.post.id}>{postCard(paper)}{replies(paper)}</section>)}
        {timeline.length > 0 && <details className="rounded border bg-white p-3">
          <summary className="min-h-12 cursor-pointer py-3 font-bold">আলোচনার ঘটনাক্রম ও সিদ্ধান্তের নথি</summary>
          <ol className="grid gap-2">{timeline.map((event) => <li key={event.id} className="break-words">
            {date.format(event.at)} · {event.name} {events[event.kind]}{event.reason ? ` · ${event.reason}` : ""}
            {event.revisionId && <span> · সংস্করণ {number.format(revisionNumbers.get(event.revisionId) ?? 0)}</span>}
          </li>)}</ol>
        </details>}
        <details className="sticky bottom-0 max-h-[75dvh] overflow-auto rounded-lg border bg-[#FAF9F6] p-3 shadow">
          <summary className="min-h-12 cursor-pointer py-3 font-bold">গবেষণাপত্র জমা দিন</summary>
          <Composer topicId={id} userId={user.id} paper />
        </details>
      </section>
    </div>
  </main>;
}
