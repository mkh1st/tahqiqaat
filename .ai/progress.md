# Progress Log — Tahqiqaat — Collaborative Islamic Research & Fatwa Archive

This file is an append-only history. The live state is in `ledger.json`.
Detail blocks are added when an AI agent runs:

```
node .ai/trigger-ledger-update.cjs --append-progress --notes="..."
```

---

## 2026-11-27 13:43 UTC — Phase 11: Design pass + real-device verification

**Status**: 🔄 in progress
**Next action**: Review design references, refine the main reading and discussion surfaces, then verify layout, contrast, accessibility and performance at mobile and desktop widths.

### Notes
First detailed project save. This block records the work completed through Phase 10 and the current workspace file inventory.

- Phases 1–2: Defined the architecture, governance, schema and AI ledger protocols. Scaffolded Next.js, TypeScript, Tailwind, automated checks and a bundle budget.

- Phase 3: Added the Drizzle schema and migrations, libSQL client, Super Admin seeding and throwaway database tests.

- Phase 4: Added mobile number and PIN sign-in, Argon2 hashes, session expiry and renewal, required PIN changes, role checks and account management.

- Phases 5–6: Added latest-activity feed, topic creation and filters, papers and nested replies, drafts, quoting, revision history, Arabic typography and responsive scholar navigation.

- Phase 7: Added private R2 uploads and reads, browser WebP compression and oversized PDF rasterization, size limits, attachment viewing and revision carry-forward. Verified with a local R2 substitute.

- Phase 8: Added selective approval, decline and revoke, append-only audit history, stale-revision guards and preservation of the effective approved snapshot.

- Phase 9: Added approved-source-only AI drafting, free-model fallback and manual compose, Arabic verification highlights, version-bound sign-off, objection handling, source staleness, atomic publication and public versioned print views. Verified with a mocked AI endpoint.

- Phase 10: Added the Bangla install manifest, PNG icons, install prompt, versioned service worker, scoped read-only topic snapshots, offline fallback, public Final Doc cache, Digital Asset Links and Bubblewrap instructions.

- Verification: npm run verify passed all 29 tests, the production build and the 172.7 KB gzip login JS size check. Chrome passed the full journey and reported zero installability errors in a temporary regular profile. Offline snapshots and loss of access after clearing the partition marker were verified. Hosted services, deployed Digital Asset Links and a signed Android installation remain unverified.

### Files changed
- `.ai/context.md`
- `.ai/ledger.json`
- `.ai/progress.md`
- `.ai/protocols/bootstrap.md`
- `.ai/protocols/ledger-schema.md`
- `.ai/protocols/ledger-update.md`
- `.ai/skill.md`
- `.ai/skills/ui-ux-pro-max/SKILL.md`
- `.ai/skills/ui-ux-pro-max/data/charts.csv`
- `.ai/skills/ui-ux-pro-max/data/colors.csv`
- `.ai/skills/ui-ux-pro-max/data/icons.csv`
- `.ai/skills/ui-ux-pro-max/data/landing.csv`
- `.ai/skills/ui-ux-pro-max/data/products.csv`
- `.ai/skills/ui-ux-pro-max/data/react-performance.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/astro.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/flutter.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/html-tailwind.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/jetpack-compose.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/nextjs.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/nuxt-ui.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/nuxtjs.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/react-native.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/react.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/shadcn.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/svelte.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/swiftui.csv`
- `.ai/skills/ui-ux-pro-max/data/stacks/vue.csv`
- `.ai/skills/ui-ux-pro-max/data/styles.csv`
- `.ai/skills/ui-ux-pro-max/data/typography.csv`
- `.ai/skills/ui-ux-pro-max/data/ui-reasoning.csv`
- `.ai/skills/ui-ux-pro-max/data/ux-guidelines.csv`
- `.ai/skills/ui-ux-pro-max/data/web-interface.csv`
- `.ai/skills/ui-ux-pro-max/scripts/core.py`
- `.ai/skills/ui-ux-pro-max/scripts/design_system.py`
- `.ai/skills/ui-ux-pro-max/scripts/search.py`
- `.ai/trigger-ledger-update.cjs`
- `.claude/launch.json`
- `.gitignore`
- `AGENTS.md`
- `README.md`
- `docs/twa.md`
- `drizzle.config.ts`
- `eslint.config.mjs`
- `next.config.ts`
- `package-lock.json`
- `package.json`
- `playwright.config.ts`
- `public/file.svg`
- `public/globe.svg`
- `public/icons/tahqiqaat-192.png`
- `public/icons/tahqiqaat-512.png`
- `public/icons/tahqiqaat-maskable.png`
- `public/next.svg`
- `public/sw.js`
- `public/vercel.svg`
- `public/window.svg`
- `scripts/check-size.mjs`
- `scripts/migrate.ts`
- `scripts/seed-admin.ts`
- `scripts/seed.ts`
- `scripts/test-e2e.mjs`
- `src/app/.well-known/assetlinks.json/route.ts`
- `src/app/admin/users/actions.ts`
- `src/app/admin/users/form.tsx`
- `src/app/admin/users/page.tsx`
- `src/app/api/attachments/[id]/route.ts`
- `src/app/api/revisions/decision/route.ts`
- `src/app/api/upload/presign/route.ts`
- `src/app/f/[topicId]/page.tsx`
- `src/app/f/[topicId]/print.tsx`
- `src/app/favicon.ico`
- `src/app/globals.css`
- `src/app/layout.tsx`
- `src/app/login/actions.ts`
- `src/app/login/form.tsx`
- `src/app/login/page.tsx`
- `src/app/manifest.ts`
- `src/app/me/pin/actions.ts`
- `src/app/me/pin/form.tsx`
- `src/app/me/pin/page.tsx`
- `src/app/offline/page.tsx`
- `src/app/page.tsx`
- `src/app/t/[id]/actions.ts`
- `src/app/t/[id]/attachments.tsx`
- `src/app/t/[id]/composer.tsx`
- `src/app/t/[id]/final/actions.ts`
- `src/app/t/[id]/final/page.tsx`
- `src/app/t/[id]/page.tsx`
- `src/app/t/[id]/review.tsx`
- `src/app/t/[id]/scholars.tsx`
- `src/app/t/[id]/upload.tsx`
- `src/app/t/new/actions.ts`
- `src/app/t/new/form.tsx`
- `src/app/t/new/page.tsx`
- `src/components/final-text.tsx`
- `src/components/mixed-text.tsx`
- `src/components/pwa.tsx`
- `src/db/client.ts`
- `src/db/migrations/0000_solid_wildside.sql`
- `src/db/migrations/meta/0000_snapshot.json`
- `src/db/migrations/meta/_journal.json`
- `src/db/schema.ts`
- `src/lib/approval.ts`
- `src/lib/authz.ts`
- `src/lib/bidi.ts`
- `src/lib/compress-image.ts`
- `src/lib/env.ts`
- `src/lib/feed.ts`
- `src/lib/final-ai.ts`
- `src/lib/final-doc.ts`
- `src/lib/login.ts`
- `src/lib/pdf-pages.ts`
- `src/lib/pdf-worker.ts`
- `src/lib/phone.ts`
- `src/lib/r2.ts`
- `src/lib/session.ts`
- `src/lib/topic-labels.ts`
- `src/lib/upload-spec.ts`
- `src/lib/workspace.ts`
- `src/proxy.ts`
- `tests/e2e/auth.spec.ts`
- `tests/e2e/r2-mock.mjs`
- `tests/helpers/database-setup.ts`
- `tests/helpers/testdb.ts`
- `tests/unit/approval.test.ts`
- `tests/unit/auth.test.ts`
- `tests/unit/bidi.test.ts`
- `tests/unit/database.test.ts`
- `tests/unit/env.test.ts`
- `tests/unit/feed.test.ts`
- `tests/unit/final-ai.test.ts`
- `tests/unit/final-doc.test.ts`
- `tests/unit/schema.test.ts`
- `tests/unit/session.test.ts`
- `tests/unit/upload.test.ts`
- `tests/unit/workspace.test.ts`
- `tsconfig.json`
- `vitest.config.mts`

---
