"use client";

import { useActionState } from "react";
import { changePin } from "./actions";

export function PinForm() {
  const [message, action, pending] = useActionState(changePin, "");
  return <form action={action} className="grid gap-4">
    {[
      ["oldPin", "বর্তমান পিন"],
      ["pin", "নতুন পিন"],
      ["confirm", "নতুন পিন আবার লিখুন"],
    ].map(([name, label]) => <label key={name}>{label}
      <input className="block min-h-12 w-full rounded border p-2" name={name} type="password"
        inputMode="numeric" autoComplete={name === "oldPin" ? "current-password" : "new-password"} maxLength={6} required />
    </label>)}
    <p role="status">{message}</p>
    <button className="min-h-12 rounded bg-emerald-900 p-2 text-white" disabled={pending}>পিন বদলান</button>
  </form>;
}
