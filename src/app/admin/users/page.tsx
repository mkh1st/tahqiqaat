import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { ROLES } from "@/db/schema";
import { can } from "@/lib/authz";
import { requireUser } from "@/lib/session";
import { UserForm } from "./form";

const labels = { super_admin: "প্রধান প্রশাসক", iftah_approver: "ইফতা অনুমোদক", board_member: "বোর্ড সদস্য" };
const input = "block min-h-12 w-full rounded border p-2";

function RoleFields({ role = "board_member", head = false }: { role?: keyof typeof labels; head?: boolean }) {
  return <>
    <label>ভূমিকা<select name="role" className={input} defaultValue={role}>
      {ROLES.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
    </select></label>
    <label className="flex min-h-12 items-center gap-2"><input name="head" type="checkbox" defaultChecked={head} />বোর্ড প্রধান</label>
  </>;
}

export default async function UsersPage() {
  const actor = await requireUser();
  if (!can(actor, "user.manage")) notFound();
  const db = await getDb();
  const accounts = await db.query.users.findMany({
    columns: { id: true, name: true, phone: true, role: true, isBoardHead: true, isActive: true },
    orderBy: (table, { asc }) => [asc(table.name)],
  });
  return <main className="mx-auto grid max-w-2xl gap-4 p-4">
    <h1 className="text-2xl font-bold">বোর্ডের সদস্য</h1>
    <UserForm>
      <h2 className="font-bold">নতুন সদস্য</h2>
      <label>নাম<input className={input} name="name" maxLength={120} required /></label>
      <label>মোবাইল নম্বর<input className={input} name="phone" type="tel" required /></label>
      <label>অস্থায়ী পিন<input className={input} name="pin" type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} required /></label>
      <RoleFields />
      <button className={input} name="operation" value="create">সদস্য যোগ করুন</button>
    </UserForm>
    {accounts.map((account) => <section className="grid gap-2" key={account.id}>
      <h2 className="font-bold">{account.name} · {account.phone}</h2>
      {!account.isActive && <p>নিষ্ক্রিয়</p>}
      {account.id !== actor.id && <UserForm>
        <input type="hidden" name="id" value={account.id} />
        <RoleFields role={account.role} head={account.isBoardHead} />
        <button className={input} name="operation" value="update">ভূমিকা সংরক্ষণ করুন</button>
        <label>নতুন অস্থায়ী পিন<input className={input} name="pin" type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} /></label>
        <button className={input} name="operation" value="reset">পিন রিসেট করুন</button>
        {account.isActive && <button className={input} name="operation" value="deactivate">নিষ্ক্রিয় করুন</button>}
      </UserForm>}
    </section>)}
  </main>;
}
