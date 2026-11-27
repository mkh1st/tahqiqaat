import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import { decideRevision, reviewInput } from "@/lib/approval";
import { env } from "@/lib/env";
import { findSession, sessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(env().APP_URL).origin) return new Response(null, { status: 403 });
  const session = await findSession((await cookies()).get(sessionCookie)?.value);
  if (!session || session.user.mustChangePin || session.user.role === "board_member") return new Response(null, { status: 403 });
  const body = await request.json().catch(() => null);
  const input = reviewInput.safeParse(body);
  if (!input.success) return new Response(null, { status: 400 });

  const status = await decideRevision(await getDb(), session.user.id, input.data);
  return new Response(null, { status });
}
