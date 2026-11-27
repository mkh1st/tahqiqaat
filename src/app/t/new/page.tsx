import Link from "next/link";
import { requireUser } from "@/lib/session";
import { TopicForm } from "./form";

export default async function NewTopicPage() {
  await requireUser();
  return <main className="mx-auto max-w-xl px-4 py-6">
    <Link href="/" className="inline-flex min-h-12 items-center underline">টপিক তালিকায় ফিরুন</Link>
    <h1 className="mb-4 text-2xl font-bold">নতুন টপিক</h1>
    <TopicForm />
  </main>;
}
