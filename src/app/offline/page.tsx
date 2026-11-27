import Link from "next/link";

export default function OfflinePage() {
  return <main className="mx-auto grid max-w-xl gap-3 p-5">
    <h1 className="text-2xl font-bold">ইন্টারনেট সংযোগ নেই</h1>
    <p>সংযোগ ফিরে এলে আবার চেষ্টা করুন।</p>
    <Link href="/" prefetch={false} className="flex min-h-12 items-center underline">প্রথম পাতায় ফিরুন</Link>
  </main>;
}
