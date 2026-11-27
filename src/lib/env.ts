import { z } from "zod";

// Lazy + cached: `next build` in CI needs no secrets; the first runtime use fails fast.
const schema = z.object({
  TURSO_DATABASE_URL: z.string().min(1),
  TURSO_AUTH_TOKEN: z.string().optional(), // not needed for file: URLs
  APP_URL: z.url(),
  // Filled in by later phases (kept optional so earlier phases boot):
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  AI_BASE_URL: z.url().default("https://openrouter.ai/api/v1"),
  AI_MODELS: z.string().default(""),
  AI_DAILY_CAP: z.coerce.number().int().positive().default(20),
  SUPER_ADMIN_PHONE: z.string().optional(),
  SUPER_ADMIN_PIN: z.string().optional(),
  TWA_SHA256_FINGERPRINT: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const r = schema.safeParse(source);
  if (!r.success) {
    const bad = r.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid or missing environment variables: ${bad}. See .env.example`);
  }
  if (!r.data.TURSO_DATABASE_URL.startsWith("file:") && !r.data.TURSO_AUTH_TOKEN) {
    throw new Error("TURSO_AUTH_TOKEN is required for non-file TURSO_DATABASE_URL");
  }
  return r.data;
}

let cached: Env | undefined;
export const env = (): Env => (cached ??= parseEnv(process.env));
