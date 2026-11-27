"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Upload } from "./upload";
import { submitPost } from "./actions";

function store(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch { /* The form still works when local storage is unavailable. */ }
}

function Fields({ storageKey, initial, quote, paper, pending, message, saved, carried }: {
  storageKey: string; initial?: { title?: string | null; body: string }; quote?: string;
  paper: boolean; pending: boolean; message: string; saved?: string; carried: number;
}) {
  const [uploading, setUploading] = useState(false);
  const body = useRef<HTMLTextAreaElement>(null);
  const title = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (saved) { store(storageKey, ""); store(storageKey + ":title", ""); return; }
    try {
      const draftBody = localStorage.getItem(storageKey);
      const draftTitle = localStorage.getItem(storageKey + ":title");
      if (body.current && draftBody !== null) body.current.value = draftBody;
      if (title.current && draftTitle !== null) title.current.value = draftTitle;
    } catch { /* The form still works when local storage is unavailable. */ }
  }, [storageKey, saved]);

  return <fieldset disabled={pending} className="grid gap-2">
    {paper && <label>গবেষণার শিরোনাম<input ref={title} className="block min-h-12 w-full rounded border p-2" name="title" maxLength={180}
      defaultValue={initial?.title ?? ""} onChange={(event) => store(storageKey + ":title", event.target.value)} required /></label>}
    {quote && <button type="button" className="min-h-12 justify-self-start underline" onClick={() => {
      if (!body.current) return;
      const quoted = quote.slice(0, 500).split("\n").map((line) => "> " + line).join("\n") + "\n\n";
      body.current.value = (quoted + body.current.value).slice(0, 24000);
      store(storageKey, body.current.value);
      body.current.focus();
    }}>উদ্ধৃতি যোগ করুন</button>}
    <label>লেখা<textarea dir="auto" ref={body} className="block w-full rounded border p-2" name="body" rows={4} required maxLength={24000}
      defaultValue={initial?.body ?? ""} onChange={(event) => store(storageKey, event.target.value)} /></label>
    <Upload carried={carried} busy={uploading || pending} setBusy={setUploading} />
    <button disabled={uploading} className="min-h-12 rounded bg-emerald-900 px-3 text-white">{pending ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}</button>
    <p role="status">{message}</p>
  </fieldset>;
}

export function Composer({ topicId, userId, parentId, postId, revision, quote, paper = false, carried = 0 }: {
  topicId: string; userId: string; parentId?: string; postId?: string;
  revision?: { id: string; title: string | null; body: string }; quote?: string; paper?: boolean; carried?: number;
}) {
  const [state, action, pending] = useActionState(submitPost.bind(null, topicId, {
    parentId, postId, baseRevisionId: revision?.id,
  }), { message: "" });
  const key = `draft:${userId}:${topicId}:${postId ? "edit:" + postId : parentId ? "reply:" + parentId : "paper"}`;
  return <form action={action} className="mt-2 rounded border bg-white p-3">
    <Fields key={state.saved ?? key} storageKey={key} initial={revision} quote={quote} paper={paper} pending={pending} message={state.message} saved={state.saved} carried={carried} />
  </form>;
}
