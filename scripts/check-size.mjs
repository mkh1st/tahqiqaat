// Budget check (skill.md §3; framework floor measured 170.4 KB gz): gzip size of every <script src> in a prerendered route's HTML.
// Usage: node scripts/check-size.mjs   (after `npm run build`)
// ponytail: only prerendered routes are measured; dynamic routes get a Playwright network check in phase 11.
import { readFileSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";

const budgets = { "login.html": 195 * 1024 }; // "/login" first-load JS gzip: Next 16 framework floor 170 KB + 25 KB app code
let failed = false;

for (const [file, limit] of Object.entries(budgets)) {
  const path = `.next/server/app/${file}`;
  if (!existsSync(path)) {
    console.error(`missing ${path} — run npm run build`);
    process.exit(1);
  }
  const html = readFileSync(path, "utf8");
  const srcs = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1].split("?")[0]))];
  let total = 0;
  for (const s of srcs) {
    const f = `.next/${s.replace(/^\/_next\//, "")}`;
    if (existsSync(f)) total += gzipSync(readFileSync(f)).length;
  }
  const ok = total <= limit;
  failed ||= !ok;
  console.log(`${ok ? "OK  " : "FAIL"} ${file}: ${(total / 1024).toFixed(1)} KB gz / ${(limit / 1024).toFixed(0)} KB (${srcs.length} scripts)`);
}
process.exit(failed ? 1 : 0);
