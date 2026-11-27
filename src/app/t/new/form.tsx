"use client";

import { useActionState } from "react";
import { departmentLabels } from "@/lib/topic-labels";
import { createTopic } from "./actions";

const field = "mt-1 block min-h-12 w-full rounded-lg border bg-white p-3";

export function TopicForm() {
  const [message, action, pending] = useActionState(createTopic, "");
  return <form action={action} className="grid gap-4">
    <fieldset>
      <legend>বিভাগ</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {Object.entries(departmentLabels).map(([department, label]) => (
          <label key={department} className="inline-flex min-h-12 items-center gap-2 rounded-lg border bg-white px-3">
            <input type="radio" name="department" value={department} required />{label}
          </label>
        ))}
      </div>
    </fieldset>
    <label>শিরোনাম<input name="title" className={field} dir="auto" maxLength={180} required /></label>
    <label>মাসআলা<textarea name="question" className={field} dir="auto" rows={7} maxLength={12000} required /></label>
    {message && <p role="alert">{message}</p>}
    <button className="min-h-12 rounded-lg bg-emerald-900 px-4 font-bold text-white" disabled={pending}>
      {pending ? "সংরক্ষণ হচ্ছে…" : "টপিক তৈরি করুন"}
    </button>
  </form>;
}
