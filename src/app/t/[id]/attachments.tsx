"use client";

import Image from "next/image";
import { useRef } from "react";

export function AttachmentView({ id, width, height }: { id: string; width: number | null; height: number | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const href = `/api/attachments/${id}`;
  if (!width || !height) return <a href={href} className="inline-flex min-h-12 items-center underline">কিতাবের PDF ডাউনলোড</a>;
  const thumbnailWidth = Math.min(160, width);
  return <>
    <button type="button" className="my-2 min-h-12 rounded border" onClick={() => dialog.current?.showModal()} aria-label="কিতাবের ছবি বড় করে দেখুন">
      <Image unoptimized src={href} width={thumbnailWidth} height={Math.max(1, Math.round(height * thumbnailWidth / width))}
        loading="lazy" alt="কিতাবের পৃষ্ঠা" className="h-auto max-w-full rounded" />
    </button>
    <dialog ref={dialog} aria-label="কিতাবের পৃষ্ঠা" className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-auto bg-[#FAF9F6] p-4 backdrop:bg-black/50">
      <form method="dialog"><button className="mb-2 min-h-12 underline">ছবি বন্ধ করুন</button></form>
      <Image unoptimized src={href} width={width} height={height} loading="lazy" alt="কিতাবের পৃষ্ঠা" className="mx-auto h-auto max-w-full" />
    </dialog>
  </>;
}
