"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { fields } from "@/lib/final-ai";
import { changeFinalDoc, createFinalDraft, mutationInput } from "@/lib/final-doc";
import { requireUser } from "@/lib/session";

export async function finalAction(topicId: string, form: FormData) {
  const actor = await requireUser();
  const db = await getDb();
  const action = form.get("action");
  const path = `/t/${encodeURIComponent(topicId)}/final`;
  let ok = false;
  if (action === "ai" || action === "manual") {
    ok = await createFinalDraft(db, actor.id, topicId, action === "ai");
  } else {
    const parsed = mutationInput.safeParse({
      action, docId: form.get("docId"), expected: form.get("expected"), note: form.get("note") ?? undefined,
      sections: action === "save" || action === "submit" ? Object.fromEntries(Object.keys(fields).map((key) => [key, form.get(key)])) : undefined,
    });
    if (parsed.success) ok = await changeFinalDoc(db, actor.id, topicId, parsed.data);
  }
  if (!ok) redirect(path + "?failed=1");
  revalidatePath("/");
  revalidatePath(`/t/${topicId}`);
  revalidatePath(`/f/${topicId}`);
  redirect(action === "publish" ? `/t/${topicId}` : path);
}
