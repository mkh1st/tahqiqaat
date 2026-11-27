"use client";
import { useActionState, type ReactNode } from "react";
import { manageUser } from "./actions";

export function UserForm({ children }: { children: ReactNode }) {
  const [message, action, pending] = useActionState(manageUser, "");
  return <form action={action} className="grid gap-3 rounded border p-4">
    <fieldset disabled={pending} className="grid gap-3">{children}</fieldset>
    <p role="status">{message}</p>
  </form>;
}
