"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { DEPARTMENTS, topics } from "@/db/schema";
import { can } from "@/lib/authz";
import { requireUser } from "@/lib/session";

export async function createTopic(_previous: string, data: FormData): Promise<string> {
  const user = await requireUser();
  if (!can(user, "topic.create")) return "টপিক তৈরির অনুমতি নেই।";
  const department = DEPARTMENTS.find((value) => value === data.get("department"));
  const rawTitle = data.get("title");
  const rawQuestion = data.get("question");
  const title = typeof rawTitle === "string" ? rawTitle.trim() : "";
  const question = typeof rawQuestion === "string" ? rawQuestion.trim() : "";
  if (!department || !title || title.length > 180 || !question || question.length > 12000) {
    return "বিভাগ নির্বাচন করুন এবং শিরোনাম ও মাসআলা সঠিকভাবে লিখুন।";
  }

  const db = await getDb();
  await db.insert(topics).values({ id: randomUUID(), department, title, question, createdBy: user.id });
  revalidatePath("/");
  redirect("/");
}
