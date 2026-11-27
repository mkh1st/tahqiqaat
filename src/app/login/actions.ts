"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authenticate } from "@/lib/login";
import { normalizePhone, normalizePin } from "@/lib/phone";
import { cookieOptions, purgeExpiredSessions, sessionCookie } from "@/lib/session";

const attempts = new Map<string, { count: number; until: number }>();

export async function login(_previous: string, data: FormData): Promise<string> {
  const phone = normalizePhone(data.get("phone"));
  const pin = normalizePin(data.get("pin"));
  if (!phone || !pin) return "সঠিক মোবাইল নম্বর ও ৪ বা ৬ সংখ্যার পিন দিন।";

  const requestHeaders = await headers();
  const ip = requestHeaders.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
  const entry = attempts.get(ip) ?? { count: 0, until: now + 60_000 };
  if (entry.count >= 20 || (!attempts.has(ip) && attempts.size >= 4096)) {
    return "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
  }
  entry.count++;
  attempts.set(ip, entry);

  const result = await authenticate(phone, pin);
  if (!result.token) {
    if (result.retryAfter) {
      const minutes = new Intl.NumberFormat("bn-BD").format(Math.ceil(result.retryAfter / 60_000));
      return `আবার চেষ্টা করতে ${minutes} মিনিট অপেক্ষা করুন।`;
    }
    return "মোবাইল নম্বর বা পিন সঠিক নয়।";
  }
  await purgeExpiredSessions();
  (await cookies()).set(sessionCookie, result.token, cookieOptions(result.expiresAt));
  redirect(result.mustChangePin ? "/me/pin" : "/");
}
