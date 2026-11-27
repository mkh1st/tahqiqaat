# Tahqiqaat — Agent Coding Protocol

Read at session start after `ledger.json` and `context.md`. These rules apply to every agent working in this repo. The global `~/.claude/CLAUDE.md` (session protocol, testing tiers, security checklist, design standard) still applies, and where this file is stricter, this file wins.

## 1. Session discipline
- `ledger.json` is the source of truth. Work only on the `next: true` item unless the user redirects.
- When a todo flips to done: update `current_phase`, `current_task` and `next`, then run `node .ai/trigger-ledger-update.cjs --task-done`.
- Never write `progress.md` without an explicit user save command. Never delete or reorder todos; append only.
- Small out-of-band fixes go in `current_task.notes`. Large ones become new todos appended at the end.

## 2. Code rules (lazy, not careless)
- Climb the ladder in order and stop at the first rung that holds: does it need to exist → already in the repo → stdlib → native platform (`<dialog>`, `<details>`, `dir="auto"`, `window.print()`, `canvas.toBlob`, `Intl`) → installed dependency → one line → minimum code.
- **Server Components by default.** A file gets `"use client"` only for interactivity: the drawer toggle, uploader, approve/decline buttons, composer draft autosave, final-doc editor, PIN keypad.
- Server Actions for mutations. Each one follows the same order: `requireUser()` → `can()` → zod parse → transaction → bump `topics.last_activity_at` → `revalidatePath`. **Validate everything before writing anything:** a refused request leaves the DB byte-identical.
- Authorization lives only in `src/lib/authz.ts` (`can(user, action, resource)`), fails closed, and is unit-tested against the matrix in `ledger.json → permissions`.
- Race-safe state changes use guarded updates (`UPDATE … WHERE id=? AND status='pending'`) and check `rowsAffected`. Zero rows means 409 with a Bangla message.
- Revisions, approval events and sign-offs are append-only. Never UPDATE their content. A user's effective sign-off is their latest row; objections block publish until that user records approve.
- Remarks nest (parent = paper or remark). Render the tree from one topic-wide query, never per-node queries.
- No new dependency without a one-line justification in the ledger task notes. Approved list: next, react, tailwindcss, drizzle-orm, drizzle-kit, @libsql/client, zod, @node-rs/argon2, aws4fetch, pdfjs-dist (dynamic import only), the Radix primitives in use, vitest, @playwright/test.
- Mark a deliberate shortcut with a `ponytail:` comment naming its limit and how to upgrade it.

## 3. Bundle and performance budgets (CI-checked from phase 2)
| Metric | Budget |
|---|---|
| Framework floor (Next 16 + React 19, empty page, measured phase 2) | 170 KB gzip, not reducible while on App Router |
| First-load JS, `/` feed | ≤ 195 KB gzip (floor + 25 KB app code) |
| First-load JS, `/t/[id]` | ≤ 215 KB gzip (floor + 45 KB) |
| `/f/[topicId]` client JS | ≤ floor + 5 KB (print button only) |
| pdfjs | separate dynamic chunk, never in a route's initial JS |
| Fonts | Hind Siliguri 400/700 (bengali+latin, preloaded, ~90 KB) + Amiri 400 (arabic, NOT preloaded, loads via unicode-range only when Arabic is on the page) |
| LCP (Moto G-class, slow 4G) | < 2.0 s |
| CLS | < 0.02 (fixed media dimensions, font fallback metrics) |
| DB round trips per page | ≤ 3 (join and batch; no N+1) |

Motion: CSS transitions only on reading routes. framer-motion (`LazyMotion` + `m`) is allowed only where the design pass in phase 11 justifies it, and never on `/f/*`. Respect `prefers-reduced-motion`. Never hide content behind animation.

## 4. Mobile-first thumb zone
- Design at 375px first, then ≥1024px.
- Primary actions (compose, approve/decline, Final Doc, drawer button) sit in the bottom 40% of the screen on mobile: a sticky bottom bar, safe-area aware (`env(safe-area-inset-bottom)`).
- Touch targets ≥ 48×48px with ≥ 8px spacing. No hover-only affordances.
- Never horizontal-scroll the page. Long Arabic lines wrap.
- Drawer: native `<dialog>`, focus trapped by the browser, `Esc` and backdrop close it, focus returns to the trigger.

## 5. Bangla-first accessibility for senior scholars
- Labels are Bangla first with English as a smaller secondary (`অনুমোদন · Approve`). **No icon-only buttons.**
- Body 18px+, line-height 1.9, contrast ≥ 7:1 for body text and ≥ 4.5:1 for UI text. Visible focus ring (emerald, 3px).
- Dates use `Intl.DateTimeFormat('bn-BD')` with relative wording for recent items ("৫ মিনিট আগে"). Numbers use Bangla digits in the UI and ASCII in storage.
- Inputs: phone and PIN fields use `inputmode="numeric"` and accept Bangla digits. The PIN pad uses large keys. Errors are spelled out in plain Bangla ("পিন ভুল হয়েছে, আর ৩ বার চেষ্টা করতে পারবেন").
- Destructive or irreversible actions (decline, revoke, publish, deactivate user) need a confirm sheet that restates what will happen. Decline and revoke need a reason.
- Every action gives feedback: a pending state on the button, then a success toast or inline error. No silent failure.
- Arabic blocks use `dir="auto"`, and Amiri at 1.35× for Arabic-majority blocks (see `context.md §6`). Never apply italic to Arabic.
- Semantic HTML: `<article>` per post, a `<time datetime>` element, landmark regions, `aria-current` on the active drawer item. Test with TalkBack once per phase.

## 6. Client-side compression rules
- Images: `createImageBitmap` → canvas, longest edge ≤ 1600px → WebP. Lower the quality 0.8 → 0.4 in steps of 0.1, then cut the size by 15% and repeat until the file is ≤ 153,600 bytes. If it still doesn't fit, refuse with a clear message. Strip EXIF (canvas does this).
- PDF ≤ 150 KB uploads as is. A larger one is rasterized with dynamically imported pdfjs (scale so the longest edge is ≤ 1600px), then each page goes through the image rule. Max 20 pages per upload.
- Max 10 attachments per revision. Show progress per file. The server re-checks mime and size (`HEAD` on R2) before recording the row. Keys are server-generated only.

## 7. Security checklist (every change)
- Authorization fails closed. Self-approval is denied. Super Admin-only AI and publish are enforced on the server, never by hiding buttons.
- Validate before writing; a refusal leaves state byte-identical.
- Secrets never reach logs or the client bundle (no `NEXT_PUBLIC_` on keys). AI logs hold status codes only.
- PINs: argon2id, lockout, generic errors. Session tokens are stored hashed.
- User text is rendered as text (React escaping). No `dangerouslySetInnerHTML`. Any stored URL must be `https:`.
- AI input is approved revisions only, wrapped as data. AI output is untrusted until a human reviews it.
- Find-or-create is race-safe (unique index + re-select).

## 8. Testing (per global tiers)
- **T1:** the Vitest files for what changed. **T2:** the suites touching the changed table, route or action. **T3:** `vitest --run` in parallel. **T4:** a Playwright journey on a throw-away `file:` libSQL DB with the real Next server. **T5:** the serial full suite before review or release.
- Always unit-tested: `can()` matrix, phone normalization (Bangla digits), `isArabicBlock`, the revision/approval state machine, sign-off quorum (majority vs Head of Board, content_hash reset), stale `source_hash`, the AI model-chain fallback (mock fetch: 429 → next model → all fail → manual).
- T4 journey (extended every phase): admin creates users → member logs in and changes PIN → creates topic → posts paper with an attachment → second member remarks → approver approves one and declines one with a reason → author edits the approved paper (new pending revision, approved snapshot kept) → admin generates the doc (mock AI) → sign-off → publish → public `/f/` readable while logged out. Assert DB rows, not only HTTP status.
- A regression test must fail before the fix. Tests never touch Turso cloud. Prove the temp DB files are deleted afterwards.

## 9. Design
Before any UI phase, read `~/.claude/design-references.md` and keep `.ai/design-ledger.md`. The tone is **calm scholarly luxury** (cream `#FAF9F6`, deep emerald `#0F5132`-family, gold hairlines, generous margins) rather than retail flash. Verify every screen at 375px and desktop in a real browser before calling it done. Use real data only.

## 10. Report format (end of every task)
List the files changed with the reason for each, the exact test counts per tier, what was NOT checked, and an **Improvement review** (what's good, what's better ranked by impact and effort, what was improved now, what was added to the ledger).
