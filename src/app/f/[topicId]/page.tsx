import { and, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { FinalText } from "@/components/final-text";
import { getDb } from "@/db/client";
import { finalDocuments } from "@/db/schema";
import { env } from "@/lib/env";
import { PrintButton } from "./print";

const read = cache(async (id: string, version: string | undefined) => {
  if (version !== undefined && (!/^[1-9]\d*$/.test(version) || !Number.isSafeInteger(Number(version)))) notFound();
  const db = await getDb();
  const doc = await db.query.finalDocuments.findFirst({
    where: and(eq(finalDocuments.topicId, id), version
      ? and(eq(finalDocuments.version, Number(version)), inArray(finalDocuments.status, ["published", "superseded"]))
      : eq(finalDocuments.status, "published")),
  });
  if (!doc) notFound();
  return doc;
});

async function load({ params, searchParams }: PageProps<"/f/[topicId]">) {
  const { v } = await searchParams;
  if (Array.isArray(v)) notFound();
  return read((await params).topicId, v);
}

export async function generateMetadata(props: PageProps<"/f/[topicId]">): Promise<Metadata> {
  const doc = await load(props);
  const url = new URL(`/f/${doc.topicId}?v=${doc.version}`, env().APP_URL);
  return { title: doc.title, description: doc.question.slice(0, 160), openGraph: { title: doc.title, description: doc.question.slice(0, 160), url, type: "article" } };
}

export default async function PublicFinal(props: PageProps<"/f/[topicId]">) {
  const doc = await load(props);
  const url = new URL(`/f/${doc.topicId}?v=${doc.version}`, env().APP_URL);
  return <main className="mx-auto max-w-3xl p-4">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden"><p>চূড়ান্ত ফতোয়া</p><PrintButton /></header>
    <FinalText doc={doc} />
    <footer className="mt-6 break-all border-t pt-2 text-sm">সংস্করণ {doc.version} · <a className="underline" href={url.href}>{url.href}</a></footer>
  </main>;
}
