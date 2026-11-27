"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const actions = { approved: "অনুমোদন", declined: "প্রত্যাখ্যান", revoked: "সিদ্ধান্ত প্রত্যাহার" };

export function Review({ revisionId, status, version }: {
  revisionId: string; status: "pending" | "approved" | "declined"; version: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [choice, setChoice] = useState<keyof typeof actions | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (choice) dialog.current?.showModal();
  }, [choice]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice || busy) return;
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    if (choice !== "approved" && !reason) { setMessage("কারণ লিখুন।"); return; }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/revisions/decision", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionId, decision: choice, reason }),
      });
      if (response.ok || response.status === 409) {
        dialog.current?.close();
        setMessage(response.ok ? "সিদ্ধান্ত সংরক্ষণ হয়েছে।" : "নতুন সংস্করণ এসেছে অথবা সিদ্ধান্ত ইতিমধ্যে হয়েছে।");
        router.refresh();
      } else setMessage(response.status === 403 ? "সিদ্ধান্ত দেওয়ার অনুমতি নেই।" : "সিদ্ধান্ত সংরক্ষণ হয়নি।");
    } catch { setMessage("সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।"); }
    finally { setBusy(false); }
  }

  return <div className="mt-2">
    <div className="flex flex-wrap gap-2">
      {(status === "pending" ? ["approved", "declined"] as const : ["revoked"] as const).map((decision) =>
        <button key={decision} type="button" className="min-h-12 rounded border px-3" onClick={() => {
          setMessage(""); setChoice(decision);
        }}>{actions[decision]}</button>
      )}
    </div>
    {!choice && message && <p role="status">{message}</p>}
    <dialog ref={dialog} aria-label="ইফতা সিদ্ধান্ত" onClose={() => setChoice(null)}
      className="fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none rounded-t-lg bg-[#FAF9F6] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop:bg-black/40 sm:inset-0 sm:m-auto sm:w-full sm:max-w-md sm:rounded-lg">
      {choice && <form onSubmit={submit} className="grid gap-3">
        <h3 className="text-lg font-bold">সংস্করণ {version} · {actions[choice]}</h3>
        <p>{choice === "revoked" ? "বর্তমান সিদ্ধান্ত বাতিল হবে এবং এই সংস্করণ আবার পর্যালোচনার অপেক্ষায় থাকবে।" :
          choice === "declined" ? "প্রত্যাখ্যানের কারণ বোর্ডের সদস্যরা দেখতে পাবেন।" : "এই সংস্করণটি ইফতা অনুমোদিত হিসেবে চিহ্নিত হবে।"}</p>
        {choice !== "approved" && <label>সিদ্ধান্তের কারণ
          <textarea name="reason" required maxLength={1000} rows={3} className="block w-full rounded border bg-white p-2" />
        </label>}
        {message && <p role="alert">{message}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className="min-h-12 rounded bg-emerald-900 px-3 text-white">সিদ্ধান্ত নিশ্চিত করুন</button>
          <button type="button" disabled={busy} className="min-h-12 rounded border px-3" onClick={() => dialog.current?.close()}>বাতিল</button>
        </div>
      </form>}
    </dialog>
  </div>;
}
