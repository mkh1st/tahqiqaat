import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3217";
const database = process.env.TAHQIQ_TEST_DB;
if (!database || !/^\.\/\.data\/test-[a-f0-9-]{36}\.db$/.test(database)) throw new Error("Run npm run test:e2e.");

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: [{ command: "node tests/e2e/r2-mock.mjs", url: "http://127.0.0.1:3218/health" }, {
    command: "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3217",
    url: `${baseURL}/login`,
    env: { APP_URL: baseURL, TWA_SHA256_FINGERPRINT: Array(32).fill("AA").join(":"), TURSO_DATABASE_URL: `file:${database}`, R2_LOCAL_PORT: "3218", AI_BASE_URL: "http://127.0.0.1:3218/ai", OPENROUTER_API_KEY: "mock", AI_MODELS: "limited:free,fixture:free", R2_ACCOUNT_ID: "mock", R2_ACCESS_KEY_ID: "mock", R2_SECRET_ACCESS_KEY: "mock", R2_BUCKET: "test" },
  }],
});
