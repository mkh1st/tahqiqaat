import Link from "next/link";
import { MixedText } from "@/components/mixed-text";
import { getDb } from "@/db/client";
import { DEPARTMENTS, TOPIC_STATUS } from "@/db/schema";
import { can } from "@/lib/authz";
import { parseFeed, readFeed } from "@/lib/feed";
import { requireUser } from "@/lib/session";
import { departmentLabels, statusLabels } from "@/lib/topic-labels";

const number = new Intl.NumberFormat("bn-BD");
const relative = new Intl.RelativeTimeFormat("bn-BD", { numeric: "auto" });

function activityTime(timestamp: number, now: number) {
  const minutes = Math.floor(Math.max(0, now - timestamp) / 60_000);
  if (minutes < 1) return "এইমাত্র";
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), "hour");
  return relative.format(-Math.floor(minutes / 1440), "day");
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const filters = parseFeed(await searchParams);
  const { items, next, readAt } = await readFeed(await getDb(), filters);


  function feedHref(status = "", department = "", after?: string) {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (department) params.set("department", department);
    if (after) params.set("after", after);
    const query = params.toString();
    return query ? `/?${query}` : "/";
  }

  return <main className="mx-auto max-w-3xl px-4 py-6">
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold text-emerald">তাহকীকাত</h1>
      <Link href="/t/new" className="inline-flex min-h-12 items-center rounded-lg bg-emerald-900 px-4 font-bold text-white">নতুন টপিক</Link>
    </header>
    <nav aria-label="অ্যাকাউন্ট" className="mb-4 flex flex-wrap gap-4">
      <Link href="/me/pin" className="inline-flex min-h-12 items-center underline">পিন বদলান</Link>
      {can(user, "user.manage") && <Link href="/admin/users" className="inline-flex min-h-12 items-center underline">সদস্য পরিচালনা</Link>}
    </nav>
    <h2 className="mb-3 text-xl font-bold">গবেষণার টপিক</h2>
    <nav aria-label="টপিকের অবস্থা" className="mb-4 flex flex-wrap gap-2">
      {(["", ...TOPIC_STATUS] as const).map((status) => {
        const selected = status === (filters.status ?? "");
        return <Link key={status} href={feedHref(status, filters.department)} aria-current={selected ? "page" : undefined}
          className={`inline-flex min-h-12 items-center rounded-full border px-3 ${selected ? "bg-emerald-900 text-white" : "bg-white"}`}>
          {status ? statusLabels[status] : "সব টপিক"}
        </Link>;
      })}
    </nav>
    <form action="/" className="mb-5 flex flex-wrap items-end gap-2">
      {filters.status && <input type="hidden" name="status" value={filters.status} />}
      <label>বিভাগ
        <select name="department" defaultValue={filters.department ?? ""} className="block min-h-12 rounded-lg border bg-white px-3">
          <option value="">সব বিভাগ</option>
          {DEPARTMENTS.map((department) => <option key={department} value={department}>{departmentLabels[department]}</option>)}
        </select>
      </label>
      <button className="min-h-12 rounded-lg border bg-white px-3">ফিল্টার করুন</button>
    </form>
    {items.length ? <ol className="grid gap-3">
      {items.map((topic) => <li key={topic.id}>
        <article className="rounded-lg border border-emerald-900/20 bg-white p-4">
          <div className="mb-2 flex flex-wrap gap-2 text-sm font-bold">
            <span className="rounded bg-emerald-100 px-2 py-1 text-emerald-950">{departmentLabels[topic.department]}</span>
            <span className="rounded bg-stone-100 px-2 py-1">{statusLabels[topic.status]}</span>
          </div>
          <h3 dir="auto" className="break-words text-lg font-bold"><Link className="underline" href={`/t/${topic.id}`}><MixedText text={topic.title} /></Link></h3>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-soft">
            <span>{number.format(topic.paperCount)} গবেষণাপত্র</span>
            <span>{number.format(topic.remarkCount)} মন্তব্য</span>
            <span>{number.format(topic.approvedCount)} অনুমোদিত</span>
            <time dateTime={new Date(topic.lastActivityAt).toISOString()}>হালনাগাদ {activityTime(topic.lastActivityAt, readAt)}</time>
          </div>
        </article>
      </li>)}
    </ol> : <p className="rounded-lg border bg-white p-4">এই ফিল্টারে কোনো টপিক পাওয়া যায়নি।</p>}
    {next && <Link href={feedHref(filters.status, filters.department, next)} className="mt-4 inline-flex min-h-12 items-center rounded-lg border bg-white px-4">আরও টপিক দেখুন</Link>}
    {filters.cursor && <Link href={feedHref(filters.status, filters.department)} className="mt-4 inline-flex min-h-12 items-center px-4 underline">প্রথম পাতায় ফিরুন</Link>}
  </main>;
}
