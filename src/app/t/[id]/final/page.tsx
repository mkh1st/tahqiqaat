import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FinalText } from "@/components/final-text";
import { getDb } from "@/db/client";
import { topics } from "@/db/schema";
import { can } from "@/lib/authz";
import { arabicWarnings, fields, hash } from "@/lib/final-ai";
import { approvedSources, reviewState, sourceIds, workingDoc } from "@/lib/final-doc";
import { requireUser } from "@/lib/session";
import { finalAction } from "./actions";

export const maxDuration = 60;
const button = "min-h-12 rounded border px-4 font-bold";

export default async function FinalEditor({ params, searchParams }: PageProps<"/t/[id]/final">) {
  const user = await requireUser();
  const admin = can(user, "finaldoc.edit");
  if (!admin && !can(user, "finaldoc.signoff", { decision: "approve" })) notFound();
  const { id } = await params;
  const db = await getDb();
  const topic = await db.query.topics.findFirst({ where: eq(topics.id, id) });
  if (!topic) notFound();
  const doc = await workingDoc(db, id);
  if (!admin && doc?.status !== "awaiting_signoff") notFound();
  const submit = finalAction.bind(null, id);
  const sources = doc && admin ? await approvedSources(db, id) : [];
  const stale = doc && admin && doc.sourceHash !== hash(sourceIds(sources));
  const warnings = doc && admin ? arabicWarnings(Object.keys(fields).map((key) => doc[key as keyof typeof fields]).join("\n"),
    [topic.title, topic.question, ...sources.flatMap(({ title, body }) => [title ?? "", body])]) : [];
  const state = doc ? await reviewState(db, doc) : null;
  const identity = doc && <>
    <input type="hidden" name="docId" value={doc.id} />
    <input type="hidden" name="expected" value={doc.contentHash} />
  </>;
  return <main className="mx-auto grid max-w-3xl gap-4 p-4">
    <Link className="underline" href={`/t/${id}`}>আলোচনায় ফিরুন</Link>
    {(await searchParams).failed && <p role="alert">কাজটি সম্পন্ন হয়নি। তথ্য, অনুমতি ও বর্তমান অবস্থা যাচাই করুন।</p>}
    {stale && <p role="status" className="font-bold">নতুন অনুমোদিত তথ্য — খসড়ার উৎস হালনাগাদ করুন।</p>}
    {!doc && <form action={submit} className="flex flex-wrap gap-2">
      <button className={button} name="action" value="ai">Generate Final Doc (AI)</button>
      <button className={button} name="action" value="manual">নিজে খসড়া লিখুন</button>
    </form>}
    {doc && state && <>
      <p>চূড়ান্ত ফতোয়া · সংস্করণ {doc.version}{admin && !doc.aiModel ? " · নিজে সম্পাদনা করুন" : ""}</p>
      {admin ? <form action={submit} className="grid gap-3">
        {identity}
        {Object.entries(fields).map(([key, label]) => <label className="grid gap-1 font-bold" key={key}>{label}
          <textarea name={key} dir="auto" rows={key === "title" ? 1 : 4} className="w-full rounded border bg-white p-2 font-normal" required defaultValue={doc[key as keyof typeof fields]} />
        </label>)}
        {warnings.length > 0 && <div><strong>যাচাই করুন</strong><ul>{warnings.map((span) => <li key={span}><mark lang="ar" dir="rtl">{span}</mark></li>)}</ul></div>}
        <div className="flex flex-wrap gap-2">
          <button className={button} name="action" value="save">খসড়া সংরক্ষণ</button>

          <button className={button} name="action" value="submit" disabled={!!stale}>ইফতা স্বাক্ষরের জন্য জমা দিন</button>
        </div>
      </form> : <FinalText doc={doc} />}
      {stale && <details>
        <summary className="cursor-pointer font-bold">উৎস হালনাগাদ করুন</summary>
        <p>সংরক্ষিত দলিলের ঘরটি বর্তমান অনুমোদিত উদ্ধৃতি দিয়ে বদলাবে। আবার ইফতা স্বাক্ষর নিতে হবে।</p>
        <form action={submit}>{identity}<button className={button} name="action" value="refresh">উৎস বদল নিশ্চিত করুন</button></form>
      </details>}
      {state.hasObjection && <p role="status">একটি আপত্তি বহাল আছে। আপত্তিকারী অনুমোদন দিলে তা প্রত্যাহার হবে।</p>}
      {doc.status === "awaiting_signoff" && <p>{state.quorumMet ? "প্রয়োজনীয় অনুমোদন পাওয়া গেছে।" : "প্রয়োজনীয় অনুমোদনের অপেক্ষায়।"}</p>}
      {state.votes.length > 0 && <details><summary className="cursor-pointer font-bold">ইফতা স্বাক্ষরের ইতিহাস</summary>
        <ul>{state.votes.map((vote) => <li key={vote.createdAt} className="break-words">{vote.name} · {vote.decision === "object" ? "আপত্তি" : "অনুমোদন"}{vote.note && ` · ${vote.note}`}</li>)}</ul>
      </details>}
      {!admin && <form action={submit} className="grid gap-2">
        {identity}
        <label>আপত্তির কারণ<textarea className="block w-full rounded border p-2" name="note" maxLength={1000} /></label>
        <div className="flex flex-wrap gap-2">
          <button className={button} name="action" value="approve">অনুমোদন দিন</button>
          <button className={button} name="action" value="object">আপত্তি জানান</button>
        </div>
      </form>}
      {admin && doc.status === "awaiting_signoff" && !stale && can(user, "finaldoc.publish", state) && <details>
        <summary className="cursor-pointer font-bold">প্রকাশ করুন</summary>
        <p>এই সংস্করণ সবার জন্য প্রকাশিত হবে এবং আগের সংস্করণ ইতিহাসে থাকবে।</p>
        <form action={submit}>{identity}<button className={button} name="action" value="publish">প্রকাশ নিশ্চিত করুন</button></form>
      </details>}
    </>}
  </main>;
}
