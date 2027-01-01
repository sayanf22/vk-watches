# VK Watches

Private B2B watch catalogue and admin panel for VK Watches.

- **Customers** open `/`, enter an access code, their name and mobile number, and see the catalogue
  at `/catalogue` for 2 hours. Each of the three codes (wholesale, reseller, normal) has its own
  price; customers never see stock counts. Enquiries go to WhatsApp.
- **Admins** sign in at `/vk-admin`: Super Admin, Staff and Accounts. Products, stock in the
  warehouses, sales, returns, customers, Money Manager, team logins and access codes. There is no
  public sign-up for admins: the Super Admin adds people on the Team logins page.

Next.js (App Router, every page prerendered) on Cloudflare Workers through OpenNext, with our own
API under `/api/`, two D1 databases, product photos in R2 (or in D1 until R2 is set up) and a cron
every 15 minutes.

## Layout

| Path | What is there |
| --- | --- |
| `worker/entry.js` | Worker entry: hands requests and the cron to `src/server/` |
| `src/server/` | API (`routes/`, `actions/`), sign-in and sessions, limits, cron, photo storage, page routing |
| `src/app/`, `src/components/` | Pages and UI |
| `src/lib/` | Browser store and logic shared with the Worker (`lib/admin/`) |
| `migrations/`, `migrations-media/` | Schema of `vk-watches-db` and `vk-watches-media` |
| `scripts/` | Local tooling (portable Node for Wrangler, local database reset, R2 and Resend checks) |
| `e2e/` | End-to-end tests |

## Run it locally (Windows PowerShell, from this folder)

```powershell
npm install
Copy-Item .dev.vars.example .dev.vars   # then fill in the two values
powershell -File scripts/reset-local-db.ps1
npm run build
powershell -File scripts/wrangler-local.ps1 dev --port 8787 --local-protocol https
```

Open <https://localhost:8787>. The first Super Admin sign-in is `vkwatches8@gmail.com` with
`SUPER_ADMIN_INITIAL_PASSWORD`; the access codes are on the Access codes page.

Changes under `src/server/` reload by themselves; anything else needs `npm run build` and a restart.

## Checks

```powershell
npm run typecheck
npx eslint src
```

The end-to-end tests run against the local server: see [e2e/README.md](e2e/README.md).

## Deploy

Production is the `vk-watches` Worker, built by Cloudflare Workers Builds from branch `main`
(build command `npm run build`, deploy command `npx wrangler deploy`).

1. Apply any new file in `migrations/` or `migrations-media/` to the remote database first, in
   order (for example `migrations/0004_email_links.sql` on `vk-watches-db`: the code that uses it
   must not go live before it), and record it in `d1_migrations`.
2. Push `main`.
3. Start a build. A push does not start one for this repository: call
   `POST /accounts/{account_id}/builds/triggers/f6a82b98-b881-45cf-9bd9-913aafcc55c1/builds` with the
   full 40-character `commit_hash`, then read the build log. It must show `postbuild: 19 pages copied`.

Worker secrets (dashboard, type Secret): `PASSWORD_PEPPER` (never change it: every stored password
would stop working), `SUPER_ADMIN_INITIAL_PASSWORD`, the four R2 values, and `RESEND_API_KEY` (a
sending-only Resend key for `vkwatches.in`). The plain variable `SITE_URL` in `wrangler.jsonc` is the
address used in email links; change it when `vkwatches.in` is attached to the Worker.

## Email

The Worker sends a few plain-text emails (no HTML, no tracking images) from
`VK Watches <no-reply@vkwatches.in>` through Resend: Forgot password links (60 minutes), invites and
reset links the Super Admin sends from Team logins (3 days), and a "your password was changed"
notice. Links look like `<SITE_URL>/vk-admin#set=<token>`; they work once, only the newest one works,
and only a hash of the token is stored. To stay inside Resend's free 100 a day, the Worker sends at
most 80 emails in 24 hours, 40 of them from Forgot password, and at most 3 Forgot password emails to
one login in 24 hours (so nobody can use up the 40 by asking for one address); each email is counted
in `email_log`.
Without `RESEND_API_KEY` or a valid `https:` `SITE_URL`, Forgot password and invites answer "Email is
not set up yet". Local tests never email anyone: they send to a mailbox inside the test process
(see [e2e/README.md](e2e/README.md)). `scripts/resend-check.mjs` checks a key;
`scripts/resend-last-link.mjs` shows the newest email to a throwaway test address for live checks.

## Photo storage in R2

See [docs/r2-setup.md](docs/r2-setup.md).
