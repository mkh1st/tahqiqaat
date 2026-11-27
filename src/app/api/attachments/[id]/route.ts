import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { attachments } from "@/db/schema";
import { can } from "@/lib/authz";
import { readObject } from "@/lib/r2";
import { findSession, sessionCookie } from "@/lib/session";

export async function GET(_request: Request, { params }: RouteContext<"/api/attachments/[id]">) {
  const session = await findSession((await cookies()).get(sessionCookie)?.value);
  if (!session || !can(session.user, "topic.read")) return new Response(null, { status: 403 });
  const db = await getDb();
  const file = await db.query.attachments.findFirst({ where: eq(attachments.id, (await params).id) });
  if (!file) return new Response(null, { status: 404 });
  const object = await readObject(file.r2Key);
  if (!object.ok) { await object.body?.cancel(); return new Response(null, { status: 502 }); }
  return new Response(object.body, { headers: {
    "Content-Type": file.mime,
    "Content-Length": String(file.bytes),
    "Content-Disposition": file.mime === "application/pdf" ? 'attachment; filename="kitab.pdf"' : 'inline; filename="kitab.webp"',
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
