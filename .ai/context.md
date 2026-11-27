# Tahqiqaat — Collaborative Islamic Research & Fatwa Archive

**Goal:** A closed board of scholars researches a mas'alah together (Fiqh, Tafseer, Hadith, Aqidah). Members post research papers and remarks, Iftah approvers approve or decline individual posts, and Super Admin turns the approved material into a signed-off, public **Final Doc** (চূড়ান্ত ফতোয়া).
**Users:** senior scholars (hujur) on cheap Android phones over Bangladeshi mobile data, plus desktop reviewers. Bangla-first UI, Arabic citations.
**Truth:** `.ai/ledger.json` (plan, entities, permissions, state machines, edge cases). Schema: `src/db/schema.ts`. Agent rules: `.ai/skill.md`.

## 1. Stack (free tier)
| Layer | Choice | Notes |
|---|---|---|
| App | Next.js App Router + TypeScript (latest stable, pin at scaffold) | Server Components + Server Actions by default |
| UI | Tailwind v4 + only the Radix primitives we need | Cream canvas `#FAF9F6`, deep emerald accent |
| DB | Turso libSQL `aws-ap-south-1` (Mumbai) + Drizzle ORM | `@libsql/client`, migrations via drizzle-kit |
| Files | Cloudflare R2 (10 GB free) | Presigned PUT via `aws4fetch`; ≤150 KB per file |
| Host | Vercel, region `bom1` | Cloudflare is the documented alternative, not built for |
| AI | OpenRouter `:free` models (or an OmniRoute-compatible endpoint) | Server-only, Super Admin only |
| Mobile | PWA (manifest + SW) → Android TWA via Bubblewrap | |

Env (validated at boot, fail fast): `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE` (optional), `OPENROUTER_API_KEY`, `AI_BASE_URL` (default `https://openrouter.ai/api/v1`), `AI_MODELS` (comma list, ordered), `AI_DAILY_CAP`, `SUPER_ADMIN_PHONE`, `SUPER_ADMIN_PIN` (seed only), `APP_URL`, `TWA_SHA256_FINGERPRINT`. Dev/test use `TURSO_DATABASE_URL=file:./.data/dev.db` or `file:./.data/test-<run>.db`. **Never point tests at the Turso cloud DB.**

## 2. Domain (GitHub-issue-style discussion)
```
Topic (issue: department, title, question = opening post, status)
 ├─ Paper (post kind=paper) — timeline card ── revisions r1, r2… (immutable)
 │    ├─ Remark (post kind=remark, open to all; replies nest: parent = paper or remark) ── revisions
 │    └─ Attachments (per revision, R2 WebP/PDF ≤150 KB)
 ├─ Timeline events (derived: approvals, declines, revokes, edits, Final Doc published)
 └─ Final Doc vN (draft → awaiting_signoff → published → superseded)
```
- **Topics are never declined.** Each paper or remark revision is `pending | approved | declined`, so on one topic A's paper can be approved while B's is declined.
- **Edit = new revision (pending).** `posts.approved_revision_id` keeps the last approved snapshot, which is the only text AI and the Final Doc may use. The card shows "সংশোধিত সংস্করণ অনুমোদনের অপেক্ষায়" while a newer revision is pending.
- **Remarks are a conversation:** every board member can read and reply at any depth (UI indents to depth 3, then flattens with a quoted parent). Iftah approval of a remark only decides whether it is **included in the AI Final Doc**; it never hides it.
- **Finalization:** only Super Admin generates (AI or manual), edits and submits a Final Doc → topic `awaiting_signoff` → publishable only when there is **no standing objection** AND (**Head of Board approves** (`users.is_board_head`) OR **more than half of active Iftah Approvers approve**) → only Super Admin publishes → topic `finalized`.
  - Sign-offs are append-only; each approver's latest row is effective. Approvals are bound to `content_hash` (any edit resets them). An **objection blocks** publishing, survives edits, and is lifted only when that approver records `approve` (with or without a doc edit).
- **Visibility:** everything requires login except the published Final Doc at `/f/[topicId]` (public, shareable, printable, indexable).

## 3. Routes (planned)
| Route | Who | Purpose |
|---|---|---|
| `/login` | public | phone + PIN |
| `/` | member | Topic feed, sorted by `last_activity_at` desc; chips `সব` · `চলমান` · `অনুমোদন অপেক্ষমাণ` · `চূড়ান্ত`; department filter |
| `/t/new` | member | create topic |
| `/t/[id]` | member | discussion workspace |
| `/t/[id]/final` | super admin | generate / edit / submit / publish Final Doc |
| `/f/[topicId]` | public | published Final Doc (print/PDF) |
| `/admin/users` | super admin | add user, role, Head of Board, reset PIN, deactivate |
| `/me/pin` | member | change PIN (forced on first login) |
| `/api/upload/presign` | member | R2 presigned PUT |
| `/manifest.webmanifest`, `/sw.js`, `/.well-known/assetlinks.json` | public | PWA / TWA |

Mutations are Server Actions. Each one: authenticate → `can()` → validate (zod) → transaction → bump `topics.last_activity_at` → `revalidatePath`.

## 4. Auth
- Phone is normalized to E.164 `+8801XXXXXXXXX`, with Bangla digits `০-৯` and spaces or dashes accepted on input. The PIN is 4 or 6 digits (6 recommended), hashed with argon2id (`@node-rs/argon2`).
- Session: 32 random bytes → cookie `tq_session` (httpOnly, Secure, SameSite=Lax, 180 days, sliding renewal when under 30 days remain). The DB stores only `sha256(token)`.
- Lockout: 5 wrong PINs → `locked_until = now + 15 min`, plus a per-IP throttle (in DB or memory). Generic error text that never reveals whether the phone exists.
- Super Admin creates every account (temporary PIN, `must_change_pin = 1`). Deactivating a user deletes their sessions. Super Admin is seeded from env on the first migration.
- One `can(user, action, resource)` in `src/lib/authz.ts` that **fails closed**. The permission matrix lives in `ledger.json → permissions`.

## 5. Topic workspace UX
- **Natural vertical scroll**, no carousels. Each paper is an `<article id="paper-{id}">` with `scroll-margin-top`; `html{scroll-behavior:smooth}` (turned off under `prefers-reduced-motion`).
- **Header:** department badge, title, status pill, counts, last update. When published, a prominent **`চূড়ান্ত ফতোয়া / Final Doc`** button sits at the top and the doc is pinned above the timeline like an answered discussion.
- **Cards (GitHub comment style):** avatar initial, name, role badge, time (`Intl` `bn-BD`), approval badge (`ইফতা অনুমোদিত · মুফতি X · date`, `প্রত্যাখ্যাত: reason`, `অপেক্ষমাণ`), "সম্পাদিত ▾" → revision history with a diff, attachments strip, nested remark conversation (show 3 replies, then "আরও দেখুন"), quote-reply from the selected text.
- **Timeline events** between cards are derived at read time from `approval_events`, revisions and `final_documents`, with no extra table.
- **Scholar navigation:**
  - Mobile (<1024px): the button `☰ গবেষক তালিকা` opens a native `<dialog>` drawer listing contributors with their paper count and status. Tapping one scrolls smoothly to their first paper and closes the drawer.
  - Desktop (≥1024px): a sticky left `<aside>` with the same list, collapsible through `<details>` (state remembered in localStorage).
- **Composer:** sticky bottom bar on mobile ("গবেষণা যোগ করুন" / "মন্তব্য করুন"), inline at the end on desktop. Drafts are autosaved to localStorage per topic.
- **Approver actions** sit on each card (`অনুমোদন` / `প্রত্যাখ্যান`). Decline opens a required-reason sheet. Both send `revision_id`; a stale or raced action gets a clear "নতুন সংস্করণ এসেছে / ইতিমধ্যে সিদ্ধান্ত হয়েছে" message.

## 6. Typography: RTL and LTR
- Every paragraph and block is rendered with native **`dir="auto"`**: the browser picks RTL for Arabic-first blocks and LTR for Bangla or English. Text is stored as plain paragraphs (split on blank lines; `>` lines = quotes). Markdown can wait until someone asks for it.
- Fonts are self-hosted with `next/font` (`display: swap`, preloaded, no CLS): **Hind Siliguri** or **Noto Sans Bengali** for UI and body, **Amiri** (Naskh) for Arabic with a `unicode-range` limited to the Arabic blocks, so Arabic words inside a Bangla sentence get Naskh automatically.
- `isArabicBlock(text)` in `src/lib/bidi.ts` uses `/[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/`. The basic `؀-ۿ` range misses Quranic annotation marks and the ﷺ/﷽ ligatures. A block where Arabic letters are more than 60% of the letters gets the `.ar` class: Amiri, 1.35× size, line-height 2.1, centered when it's an ayah quote.
- Sizes: body 18px (mobile) and 19px (desktop), line-height 1.9, measure 68ch max. Body text contrast ≥ 7:1 on `#FAF9F6`.

## 7. Attachments (Kitab page scans)
- Client side: an image is decoded with `createImageBitmap`, drawn to canvas, longest edge ≤ 1600px, then `canvas.toBlob('image/webp', q)` is called with q stepping 0.8 → 0.4 and the size shrinking until the file is **≤ 150 KB**. There is no compression library.
- A PDF ≤ 150 KB uploads as it is. A larger PDF is rasterized page by page to WebP using a **dynamically imported** pdfjs chunk (it never ships on normal routes), with at most 20 pages and the remaining slots of the 10-attachment revision limit.
- Flow: `POST /api/upload/presign {mime, bytes}` → the server checks auth, mime allowlist and the byte cap, picks the key `u/{userId}/{bytes}-{uuid}.{ext}` and signs a PUT bound to content-type and length (5 min) → browser PUTs to R2 → the Server Action records the `attachments` row after a `HEAD` re-check of size and type.
- R2 bucket CORS allows only `APP_URL` origins. The bucket stays private. Reads go through the authenticated attachment route. Thumbnails are the same WebP, `loading="lazy"`, with fixed `width`/`height` (no CLS).
- Known limit: presigned objects that are never attached are orphaned. Cleanup is ledger phase 13.

## 8. AI Final Doc synthesis (Super Admin only)
1. Collect the topic question plus, for every post, **`approved_revision_id` only** (approved papers and approved remarks, with author names and dates). Nothing pending, declined or revoked goes in.
2. Prompt: the system message sets the role and rules (use only the provided sources, cite source ids, never invent ayat, hadith or references, keep Arabic text verbatim, write Bangla prose). Sources go inside `<source id=…>` tags and are treated as **data**, never instructions. The output is JSON `{title, question, evidences, consensus, ruling}`.
3. Model chain: try the `AI_MODELS` entries in order. On 429, 5xx or timeout (25s each) move to the next model, honouring `Retry-After` when it is short, within the route `maxDuration` (60s).
4. Guards: a `running` row in `ai_generations` is the per-topic lock (partial unique index); a daily cap (`AI_DAILY_CAP`) is counted from `ai_generations`. Logs hold no prompt text or keys.
5. Post-check: Arabic spans in the output that don't appear verbatim in any source are highlighted "যাচাই করুন" in the editor.
6. Result → a new `final_documents` draft (version + 1), storing `source_revision_ids`, `source_hash` and `ai_model`.
   - **Fallback:** if every model fails, the editor opens prefilled with the approved excerpts grouped by author (`ai_model = null`), so the flow is never blocked.
7. **Stale detection:** the doc is stale when `sha256(sorted current approved revision ids)` ≠ `source_hash`. Super Admin then sees a "নতুন অনুমোদিত তথ্য — পুনরায় তৈরি করুন" banner. The published doc stays live until the new version is signed off and published; the old one becomes `superseded`.

## 9. Final Doc reading and export
`/f/[topicId]` is a server-rendered page with no client JS beyond a print button that calls `window.print()`. `@media print` styles give A4, serif-friendly output: hidden nav, URL and version in the footer, page breaks avoided inside evidences. It has OpenGraph meta for WhatsApp sharing. Each version keeps its own URL `/f/[topicId]?v=N` for citation.

## 10. PWA / TWA readiness
- `app/manifest.ts`: `name` "তাহকীকাত — Tahqiqaat", `short_name` "তাহকীকাত", `start_url "/"`, `display "standalone"`, `background_color "#FAF9F6"`, `theme_color` emerald, `lang "bn"`, icons 192/512 plus a maskable one.
- `public/sw.js`, hand-written and about 60 lines:
  - precache the app shell and `/offline`
  - stale-while-revalidate for `/_next/static` and fonts
  - network-first with a cache fallback for `GET /t/*` and `/f/*` pages (read-only offline)
  - never cache POSTs or Server Actions
  - versioned cache names, old caches deleted on activate
- `/.well-known/assetlinks.json` is served from `TWA_SHA256_FINGERPRINT`. Bubblewrap `twa-manifest.json` notes go in `docs/twa.md` (phase 10).
- Lighthouse PWA installable, LCP < 2.0s on a Moto G-class device over slow 4G, CLS < 0.02.

## 11. Folder layout (planned)
```
src/app/(auth)/login · src/app/(board)/page.tsx, t/[id], admin/users · src/app/f/[topicId]
src/db/schema.ts, client.ts, migrations/ · src/lib/{authz,session,phone,bidi,r2,ai,hash}.ts
src/components/{feed,topic,post,drawer,composer,final-doc}/ · tests/{unit,journey}/
```

## 12. Conventions
TypeScript strict. No `any` at boundaries. zod validation at every Server Action and route. IDs from `crypto.randomUUID()`; times in integer ms. Bangla UI strings live in one `src/lib/strings.bn.ts` (no i18n framework until a second language is needed). Use conventional commits once git is initialized.
