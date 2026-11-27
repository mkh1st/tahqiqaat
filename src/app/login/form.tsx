"use client";

import { useActionState, useState } from "react";
import { login } from "./actions";

export function LoginForm() {
  const [message, action, pending] = useActionState(login, "");
  const [pin, setPin] = useState("");
  return <form action={action} className="grid gap-4">
    <label>মোবাইল নম্বর
      <input className="block min-h-12 w-full rounded border p-2" name="phone" type="tel" autoComplete="username" required />
    </label>
    <label>পিন
      <input className="block min-h-12 w-full rounded border p-2" name="pin" type="password"
        inputMode="numeric" autoComplete="current-password" maxLength={6} required
        value={pin} onChange={(event) => setPin(event.target.value)} />
    </label>
    <div className="grid grid-cols-3 gap-2" aria-label="পিন কিপ্যাড">
      {"১২৩৪৫৬৭৮৯০".split("").map((digit) =>
        <button key={digit} type="button" className="min-h-12 rounded border"
          onClick={() => setPin((value) => (value + digit).slice(0, 6))}>{digit}</button>)}
      <button type="button" className="min-h-12 rounded border" onClick={() => setPin((value) => value.slice(0, -1))}>মুছুন</button>
    </div>
    <p role="status">{message}</p>
    <button className="min-h-12 rounded bg-emerald-900 p-2 text-white" disabled={pending}>প্রবেশ করুন</button>
  </form>;
}
