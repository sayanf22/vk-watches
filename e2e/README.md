# Local end-to-end tests

These scripts test the real app (Worker API, D1 and the pages) on your own computer with
`wrangler dev` and **local** D1 databases. Nothing here touches the Cloudflare account.

## What you need

- Windows PowerShell, Node and `npm install` done in `web/`.
- Python 3.13 with Playwright: `pip install playwright pillow` (Pillow draws the test photos).
- Google Chrome (the scripts use Playwright's `channel="chrome"`, so no browser download is needed).
- A `web/.dev.vars` file (gitignored) with local test values, copied from `.dev.vars.example`:

  ```
  PASSWORD_PEPPER=<64 hex chars>
  SUPER_ADMIN_INITIAL_PASSWORD=<at least 12 chars>
  ```

  The scripts read `SUPER_ADMIN_INITIAL_PASSWORD` from this file for the Super Admin's first sign-in.

## Portable Node

Wrangler's local dev server and local D1 need Node 22.19 or newer. `scripts/wrangler-local.ps1`
downloads the latest Node 22 zip from nodejs.org into `%TEMP%\vk-node22` (checked against
`SHASUMS256.txt`) and runs the project's Wrangler with it. The system Node is not changed.
Use the wrapper for every local Wrangler command:

```powershell
powershell -File scripts/wrangler-local.ps1 <wrangler args>
```

The Next.js/OpenNext build itself works on the system Node.

## Steps (from `web/`)

If `npm run dev` is running it keeps the default local database open. Set
`$env:VK_PERSIST = '.wrangler/e2e'` first: the wrapper and the reset script then use that folder
instead, and the dev server is left alone.

1. Fresh local databases (deletes only `.wrangler/state/v3/d1`, then applies both migration folders):

   ```powershell
   powershell -File scripts/reset-local-db.ps1
   ```

2. Build the app (needed again after any change outside `src/server/`):

   ```powershell
   npm run build
   ```

   This is `opennextjs-cloudflare build` plus `scripts/postbuild.mjs`, which copies the prerendered
   pages into the static assets (so pages are served without loading the Next.js server) and checks
   them against `src/server/pages.json`. A bare `npx opennextjs-cloudflare build` skips that step.

3. Start the local server in its own window and wait for `Ready on https://127.0.0.1:8787`:

   ```powershell
   powershell -File scripts/wrangler-local.ps1 dev --port 8787 --local-protocol https --var R2_BUCKET: --var SITE_URL:https://localhost:8787 --var RESEND_API_KEY:local-test-key --var RESEND_API_URL:http://127.0.0.1:9125/emails
   ```

   The four `--var` flags:
   - `R2_BUCKET:` (empty) keeps photos in the local D1 (see below).
   - `SITE_URL:https://localhost:8787` makes email links point at this local server (otherwise
     they use the live address from `wrangler.jsonc`).
   - `RESEND_API_KEY:local-test-key` is a dummy key, so email counts as set up. Never put a real
     Resend key in `.dev.vars` or on this command line.
   - `RESEND_API_URL:http://127.0.0.1:9125/emails` sends every email to `e2e/mailbox.py`, a small
     stand-in for Resend that runs **inside the test process** on `127.0.0.1:9125` while
     `api_logins.py --part reset|invite` or `ui_logins.py` runs. Nothing is sent to Resend or to a
     real person; test addresses are all `@example.com`. The Worker accepts this override only for
     `http://127.0.0.1:<port>` or `http://localhost:<port>`.

   HTTPS matters: the `__Host-` cookies are `Secure`, so they only work over https, as in production.
   Wrangler rebuilds `src/server/` changes by itself; page changes need step 2 and a restart.

   If your `.dev.vars` has `R2_BUCKET` filled but the other R2 values empty, photo uploads answer 500
   ("Photo storage is not set up completely"). That is why the command has `--var R2_BUCKET:` (an
   empty value): photos stay in the local D1.

4. Run the scripts, in this order on a fresh database:

   ```powershell
   $env:PYTHONIOENCODING = 'utf-8'
   python e2e/api_security.py https://localhost:8787
   python e2e/pages_static.py https://localhost:8787
   python e2e/api_data.py https://localhost:8787 --part people
   python e2e/api_data.py https://localhost:8787 --part products
   python e2e/api_data.py https://localhost:8787 --part money
   python e2e/ui_help.py https://localhost:8787
   python e2e/ui_e2e.py https://localhost:8787
   python e2e/api_logins.py https://localhost:8787 --part security
   python e2e/api_logins.py https://localhost:8787 --part reset
   python e2e/api_logins.py https://localhost:8787 --part invite
   python e2e/ui_logins.py https://localhost:8787
   ```

   Each line printed is `PASS ...` or `FAIL ...`; the last line is `ALL PASS` or the number of
   failures, and the exit code is 1 when anything failed. `api_security.py` needs the Super Admin's
   first sign-in, so run it first after a reset. The other scripts reset the Super Admin to the
   first-login secret and clean up their own test rows, so they can be run again on their own.

| Script | Covers |
| --- | --- |
| `api_security.py` | admin 404 gate, first sign-in, cookie flags, lockout, Origin check, access codes, session expiry by cron |
| `pages_static.py` | pages served from the prerendered cache (`x-opennext-cache: HIT`) for HTML, RSC and segment prefetch, Cache-Control per page type, admin 404 gate, the Worker's 404 for unknown paths, trailing-slash 308, robots.txt and icons, no CSP violations or sideways scroll on `/` and `/vk-admin` |
| `api_data.py --part people` | sync, role limits, codes, team, sessions, customers, settings, catalogue prices, My list |
| `api_data.py --part products` | photo upload and serving, products, stock add/remove/move/set, Sold out |
| `api_data.py --part money` | sales, mark paid, returns, Money Manager, repeating entries with cron |
| `ui_help.py` | help videos, "How this page works", first-run guide, the sign-in page's Forgot password help, customer guide |
| `ui_e2e.py` | the whole app in the browser for every role, plus every page at 1440, 390 and 360 px |
| `api_logins.py --part security` | 30-day admin sessions, 12-character passwords, 8-character access codes, the visitor sees the name typed in this visit, customer sign-up with a returning mobile |
| `api_logins.py --part reset` | Forgot password: the email, no enumeration, hashed single-use links, what a reset does, expiry, newest link wins, rate limits, daily cap, cron clean-up, `scripts/resend-last-link.mjs` against the mailbox |
| `api_logins.py --part invite` | invites and Super Admin links: invite emails, first password, Resend invite, Send reset link, login IDs, roles, limits, turned-off / renamed / deleted members, failed sends, daily cap |
| `ui_logins.py` | the sign-in page's Forgot password, Check your email and set-password screens, invites on Team logins, the 12-character check, Who's online for team sign-ins, at 1440, 390 and 360 px |

`ui_e2e.py`, `ui_help.py` and `ui_logins.py` save screenshots to `e2e/out/` (gitignored). `api_data.py` saves a few to `%TEMP%`.

## R2 photo storage

`r2_storage.py` runs photo upload, serving and clean-up against a local R2 bucket with an S3
endpoint (`e2e/r2-s3/`). Start these two servers in their own windows, then run the script:

```powershell
powershell -File scripts/wrangler-local.ps1 dev --config e2e/r2-s3/wrangler.jsonc --port 9000 --ip 127.0.0.1 --inspector-port 9330
powershell -File scripts/wrangler-local.ps1 dev --port 8787 --local-protocol https --var R2_ACCOUNT_ID:local --var R2_ACCESS_KEY_ID:local-test-key --var R2_SECRET_ACCESS_KEY:local-test-secret --var R2_BUCKET:vk-photos-test --var R2_ENDPOINT:http://127.0.0.1:9000/cdn-cgi/local/r2/s3
python e2e/r2_storage.py https://localhost:8787
```

## Rate limits while testing

The local server applies the real sign-in limit (20 tries per minute per IP). The scripts wait
about a minute and retry when they hit it, so a run straight after another login-heavy script can
pause for a while. Failed sign-ins are also counted in D1 (`auth_failures`); the scripts clear that
table before they start.

## Running the cron locally

The cron (every 15 minutes in production) ends expired customer sessions, posts due repeating
money entries and, in the 20:00-20:14 UTC run, deletes unused photos. With the local server running:

```powershell
curl.exe -k "https://localhost:8787/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*"
```

(Older Wrangler versions use `/cdn-cgi/handler/scheduled` instead.)

To make rows due or expired for a test, change them in the local database:

```powershell
powershell -File scripts/wrangler-local.ps1 d1 execute vk-watches-db --local --command "UPDATE recurring SET next_at = 0 WHERE note = 'Rent'"
```

## Stopping the server

Close its window, or:

```powershell
Get-Process node | Where-Object { $_.Path -like '*vk-node22*' } | Stop-Process -Force
Get-Process workerd -ErrorAction SilentlyContinue | Stop-Process -Force
```
