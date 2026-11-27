"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { requireUser } from "@/lib/session";
import { verifyUpload } from "@/lib/r2";
import { attachmentLimit } from "@/lib/upload-spec";
import { savePost } from "@/lib/workspace";

export async function submitPost(topicId: string, target: { parentId?: string; postId?: string; baseRevisionId?: string }, _state: { message: string; saved?: string }, form: FormData) {
  const actor = await requireUser();
  const body = form.get("body");
  const title = form.get("title");
  if (typeof body !== "string") return { message: "লেখা দিন।" };
  const keys = form.getAll("upload");
  if (keys.length > attachmentLimit || new Set(keys).size !== keys.length) return { message: "সংযুক্তির সংখ্যা যাচাই করুন।" };
  let files;
  try {
    const verified = await Promise.all(keys.map((key) => typeof key === "string" ? verifyUpload(actor.id, key) : null));
    files = verified.filter((file) => file !== null);
    if (files.length !== keys.length) return { message: "সংযুক্তি যাচাই হয়নি। ফাইলটি আবার যোগ করুন।" };
  } catch { return { message: "সংযুক্তির সার্ভারে সংযোগ হয়নি। আবার চেষ্টা করুন।" }; }
  const result = await savePost(await getDb(), actor, { ...target, topicId, body, files, title: typeof title === "string" ? title : undefined });
  if (!result) return { message: "সংরক্ষণ হয়নি। লেখা ও অনুমতি যাচাই করুন। অন্য সংস্করণ থাকলে পাতা আবার খুলুন।" };
  revalidatePath("/");
  revalidatePath(`/t/${topicId}`);
  return { message: "সংরক্ষণ হয়েছে।", saved: result.revisionId };
}
