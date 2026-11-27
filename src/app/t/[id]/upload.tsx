"use client";

import { useState } from "react";
import { compressImage } from "@/lib/compress-image";
import { attachmentLimit, uploadLimit } from "@/lib/upload-spec";

export function Upload({ carried, busy, setBusy }: { carried: number; busy: boolean; setBusy: (value: boolean) => void }) {
  const [files, setFiles] = useState<{ key: string; label: string }[]>([]);
  const [message, setMessage] = useState("");
  const available = attachmentLimit - carried - files.length;

  async function upload(blob: Blob, label: string) {
    const response = await fetch("/api/upload/presign", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mime: blob.type, bytes: blob.size }),
    });
    if (!response.ok) throw new Error("Upload signing failed");
    const { url, key } = await response.json() as { url: string; key: string };
    const result = await fetch(url, {
      method: "PUT", headers: { "Content-Type": blob.type, "If-None-Match": "*" },
      body: blob, credentials: "omit", redirect: "error",
    });
    if (!result.ok) throw new Error("Object upload failed");
    return { key, label };
  }

  async function attach(file: File) {
    setBusy(true);
    setMessage("ফাইল প্রস্তুত হচ্ছে…");
    try {
      if (file.size < 1 || file.size > 30 * 1024 * 1024) throw new Error("Invalid file size");
      const planned: { blob: Blob; label: string }[] = [];
      if (file.type === "application/pdf" && file.size > uploadLimit) {
        const { rasterizePdf } = await import("@/lib/pdf-pages");
        for await (const blob of rasterizePdf(file, available)) {
          planned.push({ blob, label: `${file.name} · ${planned.length + 1}` });
        }
      } else if (file.type === "application/pdf") planned.push({ blob: file, label: file.name });
      else if (["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        planned.push({ blob: (await compressImage(file)).blob, label: file.name });
      } else throw new Error("Unsupported file");
      for (const [index, item] of planned.entries()) {
        setMessage(`আপলোড হচ্ছে ${index + 1}/${planned.length}…`);
        const uploaded = await upload(item.blob, item.label);
        setFiles((previous) => [...previous, uploaded]);
      }
      setMessage("সংযুক্তি প্রস্তুত। লেখাটি সংরক্ষণ করুন।");
    } catch {
      setMessage("ফাইল যোগ করা যায়নি। JPG, PNG, WebP বা PDF দিন। প্রতি লেখায় সর্বোচ্চ ১০টি সংযুক্তি।");
    } finally { setBusy(false); }
  }

  return <div className="grid gap-2">
    {available > 0 && <label>কিতাবের ছবি বা PDF
      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} className="block min-h-12 w-full text-sm"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void attach(file);
        }} />
    </label>}
    {files.map(({ key, label }) => <div key={key} className="flex min-w-0 items-center gap-2">
      <input type="hidden" name="upload" value={key} />
      <span className="min-w-0 break-all text-sm">{label}</span>
      <button type="button" disabled={busy} className="min-h-12 underline" onClick={() => setFiles((previous) => previous.filter((item) => item.key !== key))}>সরান</button>
    </div>)}
    {message && <p role="status" className="text-sm">{message}</p>}
  </div>;
}
