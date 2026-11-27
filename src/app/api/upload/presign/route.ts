import { cookies } from "next/headers";
import { can } from "@/lib/authz";
import { env } from "@/lib/env";
import { presignUpload } from "@/lib/r2";
import { findSession, sessionCookie } from "@/lib/session";
import { uploadSpec } from "@/lib/upload-spec";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(env().APP_URL).origin) return new Response(null, { status: 403 });
  const session = await findSession((await cookies()).get(sessionCookie)?.value);
  if (!session || !can(session.user, "post.create")) return new Response(null, { status: 403 });
  const text = await request.text();
  if (text.length > 256) return new Response(null, { status: 400 });
  let spec;
  try {
    const input = JSON.parse(text);
    spec = uploadSpec(input?.mime, input?.bytes);
  } catch { return new Response(null, { status: 400 }); }
  if (!spec) return new Response(null, { status: 400 });
  try { return Response.json(await presignUpload(session.user.id, spec), { headers: { "Cache-Control": "no-store" } }); }
  catch { return new Response(null, { status: 503 }); }
}
