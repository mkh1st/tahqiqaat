import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const ok = { TURSO_DATABASE_URL: "file:./.data/test.db", APP_URL: "http://localhost:3000" };

describe("parseEnv", () => {
  it("accepts minimal local config and applies defaults", () => {
    const e = parseEnv(ok);
    expect(e.AI_DAILY_CAP).toBe(20);
    expect(e.AI_BASE_URL).toBe("https://openrouter.ai/api/v1");
  });
  it("names the missing variable", () => {
    expect(() => parseEnv({ APP_URL: ok.APP_URL })).toThrow(/TURSO_DATABASE_URL/);
  });
  it("requires a token for remote Turso", () => {
    expect(() => parseEnv({ ...ok, TURSO_DATABASE_URL: "libsql://x.turso.io" })).toThrow(/TURSO_AUTH_TOKEN/);
  });
  it("rejects bad URLs", () => {
    expect(() => parseEnv({ ...ok, APP_URL: "nope" })).toThrow(/APP_URL/);
  });
});
