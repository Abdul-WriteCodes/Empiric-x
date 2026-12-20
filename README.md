# EmpiricX — Research Intelligence

Upload academic papers, get a comparable table of methodology, variables, findings and limitations, then a cross-paper synthesis. Next.js 15 + TypeScript on Cloudflare Workers with a Cloudflare D1 database.

Live at **https://empiricx.8p8.dev**

This is version 2, a ground-up rebuild of the Streamlit prototype. It uses the same stack and auth design as Hevalx.

## Release status

| Phase | What | Status |
|---|---|---|
| 1 | Project foundation, email + password accounts, landing page, signed-in shell | **This release** |
| 2 | Credit ledger (reserve, then commit or refund), free trial after email verification, Resend email (verify + reset) | Next |
| 3 | Paper upload, in-browser PDF/DOCX parsing, GPT-4o extraction, results table, saved projects | Planned |
| 4 | Cross-paper synthesis, exports (Excel, Word, CSV, JSON, LaTeX) built in the browser | Planned |
| 5 | Flutterwave credit packs | Planned |
| 6 | Admin dashboard, landing-page content, SEO | Planned |

## How login works

- `POST /api/auth/register`, `/login`, `/logout`, `GET /api/auth/me`
- Passwords: PBKDF2-SHA256, 100,000 iterations (the Workers maximum), random salt per user.
- Sessions: a random token; only its SHA-256 hash is stored in D1. The browser holds it in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie (`ex_session`) for 30 days.
- 5 failed logins for the same email + network lock that pair out for 15 minutes. Sign-ups are limited per network.
- Write requests from other websites are rejected (Origin check).
- No secrets are needed in this release.

## Deploy from your phone (GitHub + Cloudflare)

1. Create a D1 database named `empiricx-db` (Cloudflare dashboard, *Storage & Databases, D1*) and copy its Database ID.
   Put it in `wrangler.jsonc` (`database_id`). The deploy fails until the placeholder is replaced.
2. *Workers & Pages, Create, Import a repository*, pick this repo.
   - Worker name: `empiricx` (must match `name` in `wrangler.jsonc`)
   - Build command: `npm run build:cloudflare`
   - Deploy command: `npx wrangler d1 migrations apply DB --remote && npx wrangler deploy`
3. Deploy. This creates the tables and attaches `empiricx.8p8.dev` automatically.
4. Open https://empiricx.8p8.dev and create your account.

If the migration step fails with a permissions error, change the deploy command to `npx wrangler deploy`, open
*D1, empiricx-db, Console*, paste `migrations/0001_init.sql` and run it once.
If the domain step fails, delete any old `empiricx` DNS record for 8p8.dev and redeploy.

## Local development

Node 20.9+.

```bash
npm install
npm run db:migrate:local
npm run dev
```

`npm run preview` builds and runs it in the real Workers runtime.
