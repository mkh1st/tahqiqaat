"use client";

import { useRef } from "react";

export type Scholar = { id: string; name: string; papers: { id: string; title: string; status: string }[] };

export function Scholars({ scholars }: { scholars: Scholar[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = (close = false) => <ul className="grid gap-2">
    {scholars.map(({ id, name, papers }) => <li key={id}>
      <p className="font-bold">{name} · {new Intl.NumberFormat("bn-BD").format(papers.length)}</p>
      <ul>{papers.map((paper) => <li key={paper.id}>
        <a className="block min-h-12 break-words py-2 underline" href={`#paper-${paper.id}`} onClick={close ? () => dialog.current?.close() : undefined}>
          {paper.title} <small>({paper.status})</small>
        </a>
      </li>)}</ul>
    </li>)}
  </ul>;
  return <aside className="self-start lg:sticky lg:top-4">
    <button className="min-h-12 rounded border bg-white px-3 lg:hidden" onClick={() => dialog.current?.showModal()}>☰ গবেষক তালিকা</button>
    <dialog ref={dialog} aria-label="গবেষক তালিকা" className="fixed inset-y-0 left-0 m-0 h-full max-h-none w-[min(90vw,22rem)] max-w-none overflow-auto border bg-[#FAF9F6] p-4 backdrop:bg-black/40">
      <form method="dialog"><button className="mb-3 min-h-12 underline">তালিকা বন্ধ করুন</button></form>
      {list(true)}
    </dialog>
    <details open className="hidden max-h-[85vh] overflow-auto rounded border bg-white p-3 lg:block">
      <summary className="min-h-12 cursor-pointer font-bold">গবেষক তালিকা</summary>
      {list()}
    </details>
  </aside>;
}
