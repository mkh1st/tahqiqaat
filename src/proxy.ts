import { and, eq, gt } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { sessions } from "@/db/schema";
import { cookieOptions, findSession, sessionCookie, sessionLifetime, tokenHash } from "@/lib/session";

export async function proxy(request: NextRequest) {
  const cookie = request.cookies.get(sessionCookie)?.value;
  const result = await findSession(cookie);
  if (!result || !cookie || (result.user.mustChangePin && request.nextUrl.pathname !== "/me/pin")) {
    const response = NextResponse.redirect(new URL(result ? "/me/pin" : "/login", request.url));
    response.cookies.delete("tq_offline");
    return response;
  }
  const response = NextResponse.next();
  const now = Date.now();
  if (!result.user.mustChangePin && (request.nextUrl.pathname === "/" || /^\/t\/[a-f0-9-]{36}$/.test(request.nextUrl.pathname))) {
    const partition = tokenHash("offline:" + cookie);
    const expiresAt = Math.min(now + 86400_000, result.session.expiresAt);
    response.cookies.set("tq_offline", partition, { ...cookieOptions(expiresAt), httpOnly: false });
    if (request.nextUrl.pathname !== "/") response.headers.set("X-Tahqiqaat-Offline", partition);
  }
  if (result.session.expiresAt - now < 30 * 86400_000) {
    const expiresAt = now + sessionLifetime;
    const db = await getDb();
    const [updated] = await db.update(sessions).set({ expiresAt })
      .where(and(eq(sessions.id, result.session.id), gt(sessions.expiresAt, now)))
      .returning({ id: sessions.id });
    if (updated) response.cookies.set(sessionCookie, cookie, cookieOptions(expiresAt));
  }
  return response;
}

export const config = { matcher: ["/", "/t/:path*", "/admin/:path*", "/me/:path*"] };
