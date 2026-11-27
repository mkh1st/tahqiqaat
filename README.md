# তাহকীকাত — Tahqiqaat

Collaborative Islamic research & fatwa archive (Fiqh, Tafseer, Hadith, Aqidah). Next.js App Router, Turso (libSQL) + Drizzle, Cloudflare R2, OpenRouter (Super Admin only).

**Plan, decisions, permissions, state machines:** `.ai/ledger.json` (source of truth) · architecture: `.ai/context.md` · agent rules: `.ai/skill.md`.

```powershell
npm install
Copy-Item .env.example .env.local   # local DB is file:./.data/dev.db
npm run dev                         # http://localhost:3000
npm run verify                      # typecheck + lint + unit tests + build + bundle budget
```

Other scripts: `npm test`, `npm run db:generate`, `npm run size`.

## Database setup

For local development, create the ignored `.data` directory before the first migration.
Set `TURSO_DATABASE_URL` and `APP_URL` in `.env.local`. Set `TURSO_AUTH_TOKEN` for a hosted database.
Run `npm run db:migrate` to apply the checked-in migrations.
Set `SUPER_ADMIN_PHONE` and `SUPER_ADMIN_PIN` locally, then run `npm run db:seed`.
Rerunning the seed preserves the existing administrator PIN. The initial PIN must be changed on first login once the authentication phase is in place.

## Authentication checks

Run `npm run verify` before advancing the ledger. After a production build, run
`npm run test:e2e` for the account creation and first-login journey. Install
Playwright Chromium first, or set `PLAYWRIGHT_CHANNEL=chrome` to use an installed
Chrome. The journey creates and removes its own local database.

Use an HTTPS `APP_URL` in production so session cookies carry the Secure flag.
The login IP throttle is per process. The account lockout is stored in the
database and applies across instances.

## Private R2 attachments

Set `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY` on the server.
Use a private bucket and scope the credentials to that bucket. Browser uploads use
five-minute presigned PUTs. Readers fetch linked attachments through the authenticated app.

In the [R2 CORS configuration](https://developers.cloudflare.com/r2/buckets/cors/),
set the allowed origin to the origin of `APP_URL`, the allowed method to `PUT`,
and the allowed headers to `Content-Type` and `If-None-Match`.
The browser supplies the signed Content-Length automatically.

Larger PDFs are rendered to WebP in the browser and must fit the available slots
of the ten-attachment revision limit. Split a document across posts when needed.
A successful PUT can leave an unlinked object if the author abandons the form.
Keep a reference-aware cleanup process if storage usage warrants it.

The Playwright journey starts a loopback R2 mock alongside the app. Run
`npm run test:e2e` after the production build to exercise the upload path.
