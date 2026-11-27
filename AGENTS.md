<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Tahqiqaat project rules

Session start: read `.ai/ledger.json` (source of truth), `.ai/context.md`, `.ai/skill.md`. Work only on the `next: true` ledger item; update the ledger when a task is done (`node .ai/trigger-ledger-update.cjs --task-done`). Never write `.ai/progress.md` without an explicit user save command.

- Gate before reporting done: `npm run verify`.
- Tests touching a real DB must use a throw-away `file:./.data/test-<uuid>.db`; never the Turso cloud DB.
- Parallel-test exclusion list (global-state tests that must run serially): none yet.
