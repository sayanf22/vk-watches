"""Admin login rules and customer sign-up, run against `wrangler dev` with local D1.

    python e2e/api_logins.py https://localhost:8787 --part security

Parts:
  security  30-day admin sessions (F17), 12-character minimum for new or changed passwords (F18),
            8-character minimum for new access codes (F19), the visitor sees the name typed in this
            visit while the panel keeps the saved name (F4), and customer sign-up end to end with a
            returning mobile number (visits, first visit ended, My list kept).
  reset     Forgot password and email links: the email (sender, text only, one link on SITE_URL),
            no account enumeration, hashed single-use links, what a reset does (password, sessions,
            locks, audit, "password changed" email, device cookie), expiry, newest link wins,
            password changes end links, rate limits, the public daily cap, at most 3 Forgot
            password emails per login in 24 hours, and the cron clean-up;
            scripts/resend-last-link.mjs (the live-check helper) against the local mailbox.
  invite    Super Admin invites and links: team.create with invite (no password, 72-hour link, the
            invite email, can't sign in before), the link's first-time answer, setting the password
            (invite_used_at synced, no password hash in sync, no "changed" email), team.sendLink
            (invite again ends the older link, reset link for a member with a password, login IDs,
            staff 403, 5 per member per hour, turned off / login changed / deleted links stop
            working, a failed send answers emailed false, the daily cap), team.password ends a
            pending invite.
  Emails (reset, invite) go only to the in-process mailbox (mailbox.py, 127.0.0.1:9125): start the
            server with --var SITE_URL:https://localhost:8787 --var RESEND_API_KEY:local-test-key
            --var RESEND_API_URL:http://127.0.0.1:9125/emails (e2e/README.md).

Works on a database other suites already used: it resets the Super Admin to the first-login
secret and removes its own rows (logins e2e-lg-...@example.com and e2e.lg.id, mobiles 91234001xx)
before starting and at the end.
"""
import base64
import hashlib
import hmac
import http.client
import json
import os
import re
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.parse

import mailbox
from lib import BASE, ROOT, api, d1, dev_var, finish, ok, request_context, sync_playwright

PART = sys.argv[sys.argv.index("--part") + 1] if "--part" in sys.argv else "security"
SUPER = "vkwatches8@gmail.com"
INITIAL = dev_var("SUPER_ADMIN_INITIAL_PASSWORD")
PW = "E2e-Logins-Pass-1"
STAFF = "e2e-lg-staff@example.com"
ID_LOGIN = "e2e.lg.id"
MOB_1 = "9123400101"
MOBILES = [MOB_1]
DAY = 24 * 60 * 60 * 1000
ADMIN_SESSION_MS = 30 * DAY


def now_ms():
    return int(time.time() * 1000)


def act(ctx, type_, input_=None):
    return api(ctx, "POST", "/api/admin/action", {"type": type_, "input": input_ or {}})


def login(p, who, pw):
    """Signs in on a fresh cookie jar. Waits out the local rate limit (20/min per IP) if needed."""
    for _ in range(3):
        c = request_context(p)
        r = api(c, "POST", "/api/auth/login", {"login": who, "password": pw})
        if r.status == 429:
            time.sleep(62)
            continue
        return c, r
    return c, r


def enter(ctx, code, name, mobile):
    for _ in range(3):
        r = api(ctx, "POST", "/api/access/enter", {"code": code, "name": name, "mobile": mobile})
        if r.status == 429:
            time.sleep(62)
            continue
        return r
    return r


def run_cron(ctx):
    for path in ("/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*", "/cdn-cgi/handler/scheduled?cron=*/15+*+*+*+*"):
        if api(ctx, "GET", path, origin=None).status == 200:
            return path
    return None


def full_sync(ctx):
    """All synced rows of this login (pages through), keyed by table."""
    rows, cur = {}, {}
    for _ in range(20):
        q = "?c=" + base64.urlsafe_b64encode(json.dumps(cur).encode()).decode().rstrip("=") if cur else ""
        r = api(ctx, "GET", "/api/admin/sync" + q, origin=None)
        if r.status != 200:
            break
        for k, v in r.json["rows"].items():
            rows.setdefault(k, []).extend(v)
        cur.update(r.json.get("cursors") or {})
        if not r.json.get("more"):
            break
    return rows


def pbkdf2_hash(pw):
    """Same format as hashPassword() in src/server/crypto.ts."""
    pepper = dev_var("PASSWORD_PEPPER").encode()
    key = hmac.new(pepper, pw.encode(), hashlib.sha256).digest()
    salt = os.urandom(16)
    h = hashlib.pbkdf2_hmac("sha256", key, salt, 20000, 32)
    return f"pbkdf2-sha256$20000${base64.b64encode(salt).decode()}${base64.b64encode(h).decode()}"


def cleanup():
    mobiles = ",".join(f"'{m}'" for m in MOBILES)
    mine = "SELECT id FROM users WHERE login LIKE 'e2e-lg%' OR login = 'e2e.lg.id'"
    d1(
        f"DELETE FROM email_log WHERE user_id = 'e2e-cap' OR user_id IN ({mine}); "
        f"DELETE FROM password_tokens WHERE user_id IN ({mine}); "
        "DELETE FROM auth_failures; "
        f"DELETE FROM customer_lists WHERE customer_id IN (SELECT id FROM customers WHERE mobile IN ({mobiles})); "
        f"DELETE FROM customers WHERE mobile IN ({mobiles}); "
        "DELETE FROM users WHERE login LIKE 'e2e-lg%' OR login = 'e2e.lg.id'; "
        "DELETE FROM products WHERE id = 'e2e-lg-p1'; "
        "DELETE FROM brands WHERE id = 'e2e-lg-b1'; "
        "UPDATE meta SET v = v + 1 WHERE k IN ('seq', 'cat_seq')"
    )


def setup():
    cleanup()
    d1("UPDATE users SET pass_hash = NULL WHERE id = 'super'")


def security(p):
    setup()
    sa, r = login(p, SUPER, INITIAL)
    ok(r.status == 200, f"Super Admin signs in ({r.status})")

    # ---------- F17: admin sessions end 30 days after sign-in ----------
    sid = (r.json or {}).get("sessionId")
    row = d1(f"SELECT started_at, expires_at FROM sessions WHERE id = '{sid}'")[0]
    ok(row["expires_at"] is not None and row["expires_at"] - row["started_at"] == ADMIN_SESSION_MS,
       f"a new admin session ends exactly 30 days after sign-in ({row})")

    r = act(sa, "team.create", {"name": "E2E Lg Staff", "login": STAFF, "role": "staff", "password": PW})
    ok(r.status == 200, f"team.create staff with a 17-character password ({r.status})")
    st, r = login(p, STAFF, PW)
    ok(r.status == 200, f"staff signs in ({r.status})")
    st_sid = (r.json or {}).get("sessionId")
    ok(api(st, "GET", "/api/auth/me", origin=None).status == 200, "the staff session works")
    d1(f"UPDATE sessions SET started_at = {now_ms() - 31 * DAY}, expires_at = NULL WHERE id = '{st_sid}'")
    ok(api(st, "GET", "/api/auth/me", origin=None).status == 401,
       "a session started 31 days ago without an end time -> 401")

    st2, r = login(p, STAFF, PW)
    st2_sid = (r.json or {}).get("sessionId")
    ok(r.status == 200 and api(st2, "GET", "/vk-admin/home", origin=None).status == 200, "a live staff session opens /vk-admin/home")
    past = now_ms() - 60_000
    d1(f"UPDATE sessions SET expires_at = {past} WHERE id = '{st2_sid}'")
    ok(api(st2, "GET", "/api/auth/me", origin=None).status == 401, "an admin session past its end time -> 401")
    ok(api(st2, "GET", "/vk-admin/home", origin=None).status == 404, "... and /vk-admin/home answers 404 with its cookie")
    used = run_cron(request_context(p))
    ok(used is not None, f"local cron URL answered ({used})")
    row = d1(f"SELECT end_reason, ended_at FROM sessions WHERE id = '{st2_sid}'")[0]
    ok(row["end_reason"] == "expired" and row["ended_at"] == past, f"cron marks the admin session expired ({row})")

    # ---------- F18: 12 characters for new or changed passwords ----------
    r = act(sa, "team.create", {"name": "E2E Lg Short", "login": "e2e-lg-short@example.com", "role": "staff", "password": "Eleven-char"})
    ok(r.status == 400, f"team.create with an 11-character password -> 400 ({r.status})")
    r = act(sa, "team.create", {"name": "E2E Lg Id", "login": ID_LOGIN, "role": "accounts", "password": "Twelve-chars"})
    ok(r.status == 200, f"team.create with a 12-character password -> 200 ({r.status})")
    id_user = (r.json or {}).get("id")
    r = act(sa, "team.password", {"id": id_user, "password": "Eleven-char"})
    ok(r.status == 400, f"team.password with 11 characters -> 400 ({r.status})")
    r = act(sa, "team.password", {"id": id_user, "password": "Twelve-char2"})
    ok(r.status == 200, f"team.password with 12 characters -> 200 ({r.status})")

    st3, r = login(p, STAFF, PW)
    ok(r.status == 200, f"staff signs in again ({r.status})")
    r = api(st3, "POST", "/api/auth/password", {"current": PW, "next": "Eleven-char"})
    ok(r.status == 400, f"/api/auth/password with an 11-character new password -> 400 ({r.status})")
    r = api(st3, "POST", "/api/auth/password", {"current": PW, "next": "Twelve-chars"})
    ok(r.status == 200, f"/api/auth/password with 12 characters -> 200 ({r.status})")
    _, r = login(p, STAFF, "Twelve-chars")
    ok(r.status == 200, f"the changed 12-character password signs in ({r.status})")

    d1(f"UPDATE users SET pass_hash = '{pbkdf2_hash('short-pw')}' WHERE id = '{id_user}'")
    _, r = login(p, ID_LOGIN, "short-pw")
    ok(r.status == 200, f"an existing 8-character password still signs in ({r.status})")

    # ---------- F19: 8 characters for new access codes ----------
    old = d1("SELECT code FROM access_codes WHERE type = 'wholesale'")[0]["code"]
    r = act(sa, "codes.save", {"type": "wholesale", "code": "LG-1234"})
    ok(r.status == 400, f"codes.save with a 7-character code -> 400 ({r.status})")
    new8 = f"LG{now_ms() % 1000000:06d}"
    r = act(sa, "codes.save", {"type": "wholesale", "code": new8})
    ok(r.status == 200 and d1("SELECT code FROM access_codes WHERE type = 'wholesale'")[0]["code"] == new8,
       f"codes.save with an 8-character code -> 200 ({r.status})")
    restore = ("UPDATE meta SET v = v + 1 WHERE k = 'seq'; "
               "UPDATE access_codes SET code = '{code}', ver = (SELECT v FROM meta WHERE k = 'seq') WHERE type = '{type}'")
    d1(restore.format(code=old, type="wholesale"))
    old_res = d1("SELECT code FROM access_codes WHERE type = 'reseller'")[0]["code"]
    d1(restore.format(code="LG4X", type="reseller"))
    r = api(request_context(p), "POST", "/api/access/check", {"code": "LG4X"})
    ok(r.json == {"ok": True}, f"an existing 4-character code still lets customers in ({r.json})")
    d1(restore.format(code=old_res, type="reseller"))
    ok(d1("SELECT code FROM access_codes WHERE type IN ('wholesale', 'reseller') ORDER BY type")
       == [{"code": old_res}, {"code": old}], "the old codes are back")

    # ---------- F4 + customer sign-up with a returning mobile ----------
    d1(
        "UPDATE meta SET v = v + 1 WHERE k IN ('seq', 'cat_seq'); "
        "INSERT INTO brands (id, name, ver) VALUES ('e2e-lg-b1', 'E2E Lg Brand', (SELECT v FROM meta WHERE k = 'seq')); "
        "INSERT INTO products (id, code, name, brand_id, category_ids, price_wholesale, price_reseller, price_regular, photos, specs, hidden, created_at, ver) VALUES "
        f"('e2e-lg-p1', 'E2E-LG-1', 'Lg Watch', 'e2e-lg-b1', json_array('cat-men'), 100, 200, 300, '[]', '[]', 0, {now_ms()}, (SELECT v FROM meta WHERE k = 'seq'))"
    )
    regular = d1("SELECT code FROM access_codes WHERE type = 'regular'")[0]["code"]
    c1 = request_context(p)
    r = enter(c1, regular, "Lg First", MOB_1)
    first = r.json or {}
    ok(r.status == 200 and first.get("name") == "Lg First", f"a new mobile number enters ({r.status} {first.get('name')})")
    row = d1(f"SELECT name, source, visits FROM customers WHERE mobile = '{MOB_1}'")
    ok(row == [{"name": "Lg First", "source": "access", "visits": 1}], f"one customer row is made from the entry ({row})")
    r = api(c1, "POST", "/api/list", {"op": "add", "productId": "e2e-lg-p1", "qty": 3})
    ok(r.status == 200, f"the first visit adds a watch to My list ({r.status})")

    c2 = request_context(p)
    r = enter(c2, regular, "Lg Second", MOB_1)
    second = r.json or {}
    ok(r.status == 200 and second.get("name") == "Lg Second", f"the same mobile enters again with another name; enter answers the typed name ({second.get('name')})")
    r = api(c2, "GET", "/api/access/session", origin=None)
    ok(((r.json or {}).get("session") or {}).get("name") == "Lg Second", f"/api/access/session shows the typed name ({r.json})")
    r = api(c2, "GET", "/api/catalogue", origin=None)
    ok(r.status == 200 and ((r.json or {}).get("session") or {}).get("name") == "Lg Second",
       f"/api/catalogue session shows the typed name ({(r.json or {}).get('session')})")
    row = d1(f"SELECT name, visits FROM customers WHERE mobile = '{MOB_1}'")
    ok(row == [{"name": "Lg First", "visits": 2}], f"the customer keeps the saved name and has 2 visits ({row})")
    rows = {s["id"]: s for s in full_sync(sa).get("sessions", [])}
    got = rows.get(second.get("sessionId"), {}).get("name")
    ok(got == "Lg First", f"the Super Admin's synced session row shows the saved name ({got})")
    row = d1(f"SELECT end_reason FROM sessions WHERE id = '{first.get('sessionId')}'")
    ok(row == [{"end_reason": "logout"}], f"the first visit was ended ({row})")
    r = api(c1, "GET", "/api/access/session", origin=None)
    ok((r.json or {}).get("session") is None, "the first visit's cookie no longer opens a session")
    r = api(c2, "GET", "/api/list", origin=None)
    items = (r.json or {}).get("items", [])
    ok(r.status == 200 and [(i.get("productId"), i.get("qty")) for i in items] == [("e2e-lg-p1", 3)],
       f"the second visit gets the My list line from the first visit ({items})")

    cleanup()


# ---------- reset: Forgot password and email links ----------

RESET = "e2e-lg-reset@example.com"
OFF = "e2e-lg-off@example.com"
NOBODY = "e2e-lg-nobody@example.com"
OTHER = "e2e-lg-other@example.com"
NEW_PW = "E2e-Logins-New-2"
NEW_PW2 = "E2e-Logins-New-3"
SITE = "https://localhost:8787"  # the --var SITE_URL the server was started with
LINK_PREFIX = SITE + "/vk-admin#set="
URL_RE = re.compile(r"https?://\S+")
FROM = "VK Watches <no-reply@vkwatches.in>"


def is_binding_429(r):
    """The LOGIN_LIMIT binding (20 a minute per key) answers 429 with retryInSeconds 60; D1 locks are longer."""
    return r.status == 429 and (r.json or {}).get("retryInSeconds") == 60


def post_retry(ctx, path, body):
    for _ in range(3):
        r = api(ctx, "POST", path, body)
        if is_binding_429(r):
            time.sleep(62)
            continue
        return r
    return r


def forgot(ctx, email):
    return post_retry(ctx, "/api/auth/forgot", {"email": email})


def link_check(ctx, token):
    return post_retry(ctx, "/api/auth/link", {"token": token})


def set_pw(ctx, token, pw):
    return post_retry(ctx, "/api/auth/set-password", {"token": token, "password": pw})


def locked_429(r, at_least=600):
    """A 429 from a D1 lock (not from the per-minute binding)."""
    return r.status == 429 and ((r.json or {}).get("retryInSeconds") or 0) >= at_least


def clear_limits():
    """Clears the Forgot password and link counters, and the test logins' Forgot password emails in
    email_log (one login gets at most 3 a day), so each section starts from zero."""
    d1("DELETE FROM auth_failures WHERE key LIKE 'forgot%' OR key LIKE 'link%'; "
       "DELETE FROM email_log WHERE kind = 'reset' AND user_id IN (SELECT id FROM users WHERE login LIKE 'e2e-lg%')")


def cookie_of(res, name):
    for c in res.set_cookies:
        if c.startswith(name + "="):
            return c.split(";", 1)[0].split("=", 1)[1]
    return None


def login_with_device(p, who, pw, device):
    """Signs in on a fresh cookie jar that sends only this device cookie."""
    for _ in range(3):
        c = request_context(p)
        r = c.fetch(BASE + "/api/auth/login", method="POST", data=json.dumps({"login": who, "password": pw}),
                    headers={"origin": BASE, "content-type": "application/json", "cookie": f"__Host-vk_d={device}"})
        try:
            data = r.json()
        except Exception:
            data = None
        if r.status == 429 and (data or {}).get("retryInSeconds") == 60:
            time.sleep(62)
            continue
        return r.status, data
    return r.status, data


def spoofed_post(path, body, host):
    """POST with a foreign Host and matching Origin (Python's http.client lets us set Host)."""
    u = urllib.parse.urlsplit(BASE)
    conn = http.client.HTTPSConnection(u.hostname, u.port or 443, context=ssl._create_unverified_context(), timeout=30)
    raw = json.dumps(body)
    conn.request("POST", path, body=raw, headers={
        "Host": host, "Origin": f"https://{host}", "content-type": "application/json",
        "user-agent": "Mozilla/5.0 e2e", "content-length": str(len(raw)),
    })
    res = conn.getresponse()
    status = res.status
    res.read()
    conn.close()
    return status


def mail_count(to):
    return len(mailbox.mails(to))


def next_mail(to, before, timeout=10):
    got = mailbox.wait_for(to, before + 1, timeout)
    return got[before] if len(got) > before else None


def reset(p):
    setup()
    mailbox.start()
    sa, r = login(p, SUPER, INITIAL)
    ok(r.status == 200, f"Super Admin signs in ({r.status})")
    r = act(sa, "team.create", {"name": "E2E Lg Reset", "login": RESET, "role": "staff", "password": PW})
    uid = (r.json or {}).get("id")
    ok(r.status == 200 and uid, f"staff login {RESET} made ({r.status})")
    r = act(sa, "team.create", {"name": "E2E Lg Off", "login": OFF, "role": "accounts", "password": PW})
    off_id = (r.json or {}).get("id")
    r2 = act(sa, "team.update", {"id": off_id, "name": "E2E Lg Off", "login": OFF, "role": "accounts", "active": False})
    ok(r.status == 200 and r2.status == 200, f"accounts login {OFF} made and turned off ({r.status} {r2.status})")
    r = act(sa, "team.create", {"name": "E2E Lg Id", "login": ID_LOGIN, "role": "accounts", "password": PW})
    ok(r.status == 200, f"login ID {ID_LOGIN} made ({r.status})")
    anon = request_context(p)

    # ---------- preflight: the server sends to this mailbox ----------
    r = forgot(anon, RESET)
    m = next_mail(RESET, 0)
    if not ok(r.status == 200 and m is not None, f"preflight: Forgot password reaches the local mailbox within 10 s ({r.status} {r.json})"):
        print("FAIL the server was not started with the email --var flags: "
              "--var SITE_URL:https://localhost:8787 --var RESEND_API_KEY:local-test-key "
              "--var RESEND_API_URL:http://127.0.0.1:9125/emails (see e2e/README.md)")
        cleanup()
        return

    # ---------- the email ----------
    ok(m["from"] == FROM, f"sent from {FROM} ({m['from']})")
    ok(m["auth"] == "Bearer local-test-key", "sent with the configured key as a Bearer token")
    ok(isinstance(m["body"], dict) and set(m["body"]) == {"from", "to", "subject", "text"}, f"text only, no HTML ({sorted(m['body'] or {})})")
    ok(m["to"] == [RESET], f"sent to the login's email only ({m['to']})")
    ok(m["subject"] == "VK Watches: set a new password", f"subject ({m['subject']})")
    text = m["text"] or ""
    urls = URL_RE.findall(text)
    ok(len(urls) == 1 and urls[0].startswith(LINK_PREFIX), f"exactly one link and it starts with {LINK_PREFIX} ({urls})")
    ok("E2E Lg Reset" in text and RESET in text and "The link works once." in text and "60 minutes" in text
       and "didn't ask for this" in text and text.strip().endswith("VK Watches"),
       "the text has the name, the login, single use, 60 minutes, what to do if it wasn't them, and is signed VK Watches")
    ok("<" not in text and "http://" not in text, "no HTML and no other address in the text")
    tok = mailbox.token_of(m)
    rows = d1(f"SELECT token_hash, kind, created_at, expires_at FROM password_tokens WHERE user_id = '{uid}'")
    ok(tok and len(rows) == 1 and rows[0]["token_hash"] == hashlib.sha256(tok.encode()).hexdigest(),
       "password_tokens stores the SHA-256 of the mailed token")
    ok(not d1(f"SELECT 1 AS x FROM password_tokens WHERE token_hash = '{tok}' OR id = '{tok}'"), "the plain token is stored nowhere in password_tokens")
    ok(rows and rows[0]["kind"] == "reset" and rows[0]["expires_at"] - rows[0]["created_at"] == 3_600_000,
       f"a Forgot password link works for 60 minutes ({rows[0] if rows else None})")

    # ---------- links never use the request's Host ----------
    before = mail_count(RESET)
    status = spoofed_post("/api/auth/forgot", {"email": RESET}, "evil.example")
    if status == 200:
        m2 = next_mail(RESET, before)
        link = URL_RE.findall((m2 or {}).get("text") or "")
        ok(m2 is not None and len(link) == 1 and link[0].startswith(LINK_PREFIX),
           f"Host: evil.example -> 200 and its link still uses SITE_URL ({link})")
    else:
        ok(status == 403, f"Host: evil.example with a matching Origin -> 403 ({status})")

    # ---------- no enumeration ----------
    clear_limits()
    t0 = now_ms()
    before = mail_count(RESET)
    answers = []
    for email in (RESET, NOBODY, OFF):
        r = forgot(anon, email)
        answers.append((r.status, r.json, r.text, r.headers.get("content-type"), tuple(r.set_cookies)))
    ok(answers[0][0] == 200 and answers[0][1] == {"ok": True}, f"Forgot password answers 200 {{ok: true}} ({answers[0][:2]})")
    ok(answers[0] == answers[1] == answers[2], "known, unknown and turned-off emails get the identical answer")
    ok(next_mail(RESET, before) is not None, "the known active login gets an email")
    time.sleep(1.5)
    ok(not mailbox.mails(NOBODY) and not mailbox.mails(OFF), "the unknown and the turned-off email get no email")
    ok(not d1(f"SELECT 1 AS x FROM password_tokens WHERE user_id = '{off_id}'"), "no link is stored for the turned-off login")
    audit = {a["target"]: a["n"] for a in d1(
        f"SELECT target, COUNT(*) AS n FROM audit_log WHERE action = 'password.forgot' AND at >= {t0} GROUP BY target")}
    ok(all(audit.get(e) == 1 for e in (RESET, NOBODY, OFF)), f"each request is audit-logged as password.forgot ({audit})")
    r1 = api(anon, "POST", "/api/auth/forgot", {"email": ID_LOGIN})
    r2 = api(anon, "POST", "/api/auth/forgot", {"email": "e2e.lg.none"})
    ok(r1.status == 400 and (r1.json or {}).get("reason") == "not-email" and "Super Admin" in (r1.json or {}).get("error", ""),
       f"a login ID (no @) -> 400 not-email with the Super Admin message ({r1.status} {r1.json})")
    ok(r2.status == r1.status and r2.json == r1.json, "... the same answer whether that login ID exists or not")

    # ---------- checking a link does not use it up ----------
    tok = mailbox.token_of(mailbox.mails(RESET)[-1])
    a = link_check(anon, tok)
    b = link_check(anon, tok)
    ok(a.status == 200 and b.status == 200 and a.json == b.json, f"POST /api/auth/link twice -> 200 both times ({a.status} {b.status})")
    ok((a.json or {}).get("login") == RESET and (a.json or {}).get("name") == "E2E Lg Reset" and (a.json or {}).get("firstTime") is False,
       f"the link check names the login ({a.json})")
    ok(d1(f"SELECT COUNT(*) AS n FROM password_tokens WHERE user_id = '{uid}'")[0]["n"] == 1, "the link row is still there")
    r = set_pw(anon, tok, "Eleven-char")
    ok(r.status == 400 and "12" in (r.json or {}).get("error", ""), f"set-password with 11 characters -> 400 ({r.status} {r.json})")
    ok(link_check(anon, tok).status == 200, "... and the link still works")

    # ---------- what a reset does ----------
    s1, r = login(p, RESET, PW)
    dev_old = cookie_of(r, "__Host-vk_d")
    s2, r2 = login(p, RESET, PW)
    ok(r.status == 200 and r2.status == 200 and dev_old, "the member is signed in on two devices before the reset")
    now = now_ms()
    fut = now + 3_600_000
    lock_keys = [f"login:{RESET}", f"login-all:{RESET}", f"login:{RESET}|203.0.113.9"]
    d1("INSERT OR REPLACE INTO auth_failures (key, count, first_at, locked_until) VALUES "
       + ", ".join(f"('{k}', 0, {now}, {fut})" for k in lock_keys))
    before = mail_count(RESET)
    t0 = now_ms()
    r = set_pw(anon, tok, NEW_PW)
    ok(r.status == 200 and r.json == {"ok": True, "login": RESET}, f"set-password with a good password -> 200 ({r.status} {r.json})")
    keys = ", ".join(f"'{k}'" for k in lock_keys)
    ok(d1(f"SELECT key FROM auth_failures WHERE key IN ({keys})") == [], "the member's sign-in locks are cleared")
    ok(api(s1, "GET", "/api/auth/me", origin=None).status == 401 and api(s2, "GET", "/api/auth/me", origin=None).status == 401,
       "the member's other admin sessions ended")
    ok(d1(f"SELECT COUNT(*) AS n FROM sessions WHERE user_id = '{uid}' AND ended_at IS NULL")[0]["n"] == 0, "no open session is left")
    ok(not d1(f"SELECT 1 AS x FROM password_tokens WHERE user_id = '{uid}'"), "the used link is deleted")
    rows = d1(f"SELECT user_id, target, detail FROM audit_log WHERE action = 'password.link' AND at >= {t0}")
    ok(len(rows) == 1 and rows[0]["user_id"] == uid and rows[0]["target"] == uid, f"audit row password.link ({rows})")
    m = next_mail(RESET, before)
    ok(m is not None and m["subject"] == "VK Watches: your password was changed" and not URL_RE.search(m["text"] or "")
       and RESET in (m["text"] or ""), f"a 'your password was changed' email arrives, without a link ({m and m['subject']})")
    r = set_pw(anon, tok, NEW_PW + "x")
    ok(r.status == 400 and (r.json or {}).get("reason") == "invalid", f"the same link a second time -> 400 invalid ({r.status} {r.json})")
    _, r = login(p, RESET, PW)
    ok(r.status == 401, f"the old password is refused ({r.status})")
    _, r = login(p, RESET, NEW_PW)
    dev_new = cookie_of(r, "__Host-vk_d")
    ok(r.status == 200, f"the new password signs in ({r.status})")
    d1(f"INSERT OR REPLACE INTO auth_failures (key, count, first_at, locked_until) VALUES ('login-all:{RESET}', 0, {now_ms()}, {now_ms() + 3_600_000})")
    st, data = login_with_device(p, RESET, NEW_PW, dev_old)
    ok(st == 429 and (data or {}).get("retryInSeconds", 0) > 600, f"a device cookie from before the reset is not trusted past the cross-IP lock ({st})")
    st, data = login_with_device(p, RESET, NEW_PW, dev_new)
    ok(st == 200, f"... while one from after the reset is ({st})")
    d1(f"DELETE FROM auth_failures WHERE key LIKE 'login%{RESET}%'")

    # ---------- expired link ----------
    clear_limits()
    before = mail_count(RESET)
    forgot(anon, RESET)
    tok3 = mailbox.token_of(next_mail(RESET, before))
    d1(f"UPDATE password_tokens SET expires_at = {now_ms() - 1} WHERE user_id = '{uid}'")
    r = link_check(anon, tok3)
    ok(r.status == 400 and (r.json or {}).get("reason") == "invalid", f"an expired link -> 400 invalid ({r.status} {r.json})")

    # ---------- only the newest link works ----------
    clear_limits()
    before = mail_count(RESET)
    forgot(anon, RESET)
    tok4 = mailbox.token_of(next_mail(RESET, before))
    forgot(anon, RESET)
    tok5 = mailbox.token_of(next_mail(RESET, before + 1))
    ok(tok4 and tok5 and tok4 != tok5, "two Forgot password requests send two different links")
    r4, r5 = link_check(anon, tok4), link_check(anon, tok5)
    ok(r4.status == 400 and r5.status == 200, f"the first link stops working, the newest works ({r4.status} {r5.status})")

    # ---------- the live-check helper, against the local mailbox only ----------
    env_file = os.path.join(tempfile.mkdtemp(prefix="vk-e2e-"), "test.env")
    with open(env_file, "w", encoding="utf-8") as fh:
        fh.write("RESEND_API_KEY=local-test-key\n")
    script = os.path.join(ROOT, "scripts", "resend-last-link.mjs")
    out = subprocess.run(["node", script, RESET, env_file, "--api", "http://127.0.0.1:9125"], cwd=ROOT,
                         capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
    printed = re.search(r"^Link: (\S+)$", out.stdout, re.M)
    ok(out.returncode == 0 and printed and printed.group(1) == LINK_PREFIX + tok5,
       f"scripts/resend-last-link.mjs prints the newest mailed link ({out.returncode} {out.stdout.strip()[:200]})")
    ok("Subject: VK Watches: set a new password" in out.stdout and "local-test-key" not in out.stdout + out.stderr,
       "... with its subject, and never prints the key")
    out = subprocess.run(["node", script, RESET, env_file, "--api", "https://evil.example"], cwd=ROOT,
                         capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60)
    ok(out.returncode == 1 and "FAIL --api" in out.stdout, "... and refuses to send the key to any other address")
    os.remove(env_file)

    # ---------- a password change ends open links ----------
    c, r = login(p, RESET, NEW_PW)
    r = api(c, "POST", "/api/auth/password", {"current": NEW_PW, "next": NEW_PW2})
    ok(r.status == 200, f"the member changes their own password ({r.status})")
    ok(link_check(anon, tok5).status == 400, "... and the open link stops working")
    clear_limits()
    before = mail_count(RESET)
    forgot(anon, RESET)
    tok6 = mailbox.token_of(next_mail(RESET, before))
    r = act(sa, "team.password", {"id": uid, "password": PW})
    ok(r.status == 200, f"the Super Admin sets a new password ({r.status})")
    ok(link_check(anon, tok6).status == 400, "... and the open link stops working")

    # ---------- rate limits ----------
    clear_limits()
    rs = [forgot(anon, RESET) for _ in range(4)]
    ok([x.status for x in rs[:3]] == [200] * 3 and locked_429(rs[3]),
       f"the 4th Forgot password for one email within an hour -> 429 ({[x.status for x in rs]} {rs[3].json})")
    clear_limits()
    rs = [forgot(anon, NOBODY) for _ in range(4)]
    ok([x.status for x in rs[:3]] == [200] * 3 and locked_429(rs[3]),
       f"the same for an email without a login ({[x.status for x in rs]})")
    clear_limits()
    rs = [forgot(anon, f"e2e-lg-ip{i}@example.com") for i in range(11)]
    ok([x.status for x in rs[:10]] == [200] * 10 and locked_429(rs[10]),
       f"the 11th Forgot password from one IP within an hour -> 429 ({[x.status for x in rs]})")
    clear_limits()
    before = mail_count(RESET)
    forgot(anon, RESET)
    tok7 = mailbox.token_of(next_mail(RESET, before))
    bad = "A" * 43
    rs = [link_check(anon, bad) for _ in range(10)]
    ok([x.status for x in rs[:9]] == [400] * 9 and rs[9].status == 429, f"10 wrong links from one IP -> locked ({[x.status for x in rs]})")
    r = link_check(anon, tok7)
    ok(locked_429(r), f"... then even a good link -> 429 ({r.status} {r.json})")
    r = set_pw(anon, tok7, NEW_PW)
    ok(locked_429(r), f"... and set-password -> 429 ({r.status})")
    clear_limits()
    ok(link_check(anon, tok7).status == 200, "the lock did not use the good link up")

    # ---------- public daily cap ----------
    clear_limits()
    d1("WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 39) "
       f"INSERT INTO email_log (at, kind, user_id, ok, status) SELECT {now_ms()}, 'reset', 'e2e-cap', 1, 200 FROM n")
    before = mail_count(RESET)
    links_before = d1(f"SELECT id FROM password_tokens WHERE user_id = '{uid}'")
    r = forgot(anon, RESET)
    ok(r.status == 200 and r.json == {"ok": True}, f"with 40 Forgot password emails today, the answer is the same ({r.status} {r.json})")
    time.sleep(2)
    ok(mail_count(RESET) == before, "... but no email is sent")
    ok(d1(f"SELECT id FROM password_tokens WHERE user_id = '{uid}'") == links_before, "... and no new link is stored")
    d1("DELETE FROM email_log WHERE user_id = 'e2e-cap'")

    # ---------- one login: at most 3 Forgot password emails in 24 hours ----------
    r = act(sa, "team.create", {"name": "E2E Lg Other", "login": OTHER, "role": "staff", "password": PW})
    ok(r.status == 200, f"second staff login {OTHER} made ({r.status})")
    clear_limits()
    before = mail_count(RESET)
    rs = [forgot(anon, RESET) for _ in range(3)]
    got = mailbox.wait_for(RESET, before + 3, 10)
    ok([x.status for x in rs] == [200] * 3 and len(got) == before + 3,
       f"3 Forgot password requests for one login send 3 emails ({[x.status for x in rs]} {len(got) - before})")
    time.sleep(1)  # each email_log row is written right after its send
    n = d1(f"SELECT COUNT(*) AS n FROM email_log WHERE kind = 'reset' AND user_id = '{uid}'")[0]["n"]
    ok(n == 3, f"email_log holds 3 Forgot password emails for that login ({n})")
    d1("DELETE FROM auth_failures WHERE key LIKE 'forgot%'")  # past the hourly lock, same 24 hours
    links_before = d1(f"SELECT id FROM password_tokens WHERE user_id = '{uid}'")
    r = forgot(anon, RESET)
    ok(r.status == 200 and r.json == {"ok": True}, f"the 4th request in 24 hours gets the same answer ({r.status} {r.json})")
    time.sleep(2)
    ok(mail_count(RESET) == before + 3, f"... but no email is sent ({mail_count(RESET) - before})")
    ok(d1(f"SELECT id FROM password_tokens WHERE user_id = '{uid}'") == links_before, "... and no new link is stored")
    other_before = mail_count(OTHER)
    r = forgot(anon, OTHER)
    ok(r.status == 200 and next_mail(OTHER, other_before) is not None, f"another login still gets its email ({r.status})")
    d1(f"UPDATE email_log SET at = at - {DAY} WHERE kind = 'reset' AND user_id = '{uid}'; "
       "DELETE FROM auth_failures WHERE key LIKE 'forgot%'")
    r = forgot(anon, RESET)
    ok(r.status == 200 and next_mail(RESET, before + 3) is not None,
       f"once those 3 are more than 24 hours old, the login gets an email again ({r.status})")

    # ---------- cron clean-up (daily run, 20:00-20:14 UTC) ----------
    now = now_ms()
    d1(
        f"DELETE FROM password_tokens WHERE user_id = '{uid}'; "
        "INSERT INTO password_tokens (id, token_hash, user_id, kind, created_at, expires_at) VALUES "
        f"('e2e-lg-tok-old', 'e2e-lg-hash-old', '{uid}', 'reset', {now - 7_200_000}, {now - 1000}), "
        f"('e2e-lg-tok-new', 'e2e-lg-hash-new', '{uid}', 'reset', {now}, {now + 3_600_000}); "
        "INSERT INTO email_log (at, kind, user_id, ok, status) VALUES "
        f"({now - 31 * DAY}, 'reset', 'e2e-cap', 1, 200), ({now - DAY}, 'reset', 'e2e-cap', 1, 200)"
    )
    at = int(time.time() // 86400 * 86400 + 20 * 3600 + 300) * 1000
    r = api(anon, "GET", f"/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*&time={at}", origin=None)
    ok(r.status == 200, f"the 20:05 UTC cron run ({r.status})")
    for _ in range(5):
        left = d1("SELECT id FROM password_tokens WHERE id LIKE 'e2e-lg-tok-%' ORDER BY id")
        if left == [{"id": "e2e-lg-tok-new"}]:
            break
        time.sleep(1)
    ok(left == [{"id": "e2e-lg-tok-new"}], f"the cron deletes the expired link row and keeps the fresh one ({left})")
    logs = d1("SELECT at FROM email_log WHERE user_id = 'e2e-cap' ORDER BY at")
    ok(logs == [{"at": now - DAY}], f"the cron deletes email_log rows older than 30 days ({logs})")

    links = [u for x in mailbox.mails() for u in URL_RE.findall(x["text"] or "")]
    ok(links and all(u.startswith(LINK_PREFIX) for u in links), f"every link mailed in this run starts with {LINK_PREFIX} ({len(links)} links)")
    ok(all(x["to"] and all(t.endswith("@example.com") for t in x["to"]) for x in mailbox.mails()), "every email went to an @example.com address")
    cleanup()


# ---------- invite: Super Admin invites and links ----------

INVITE = "e2e-lg-invite@example.com"
INVITE2 = "e2e-lg-invite2@example.com"
INVITE3 = "e2e-lg-invite3@example.com"
HASPW = "e2e-lg-haspw@example.com"
RENAMED = "e2e-lg-renamed@example.com"
RATE = "e2e-lg-rate@example.com"
CAPPED = "e2e-lg-capped@example.com"
CAPPED_PW = "e2e-lg-capped-pw@example.com"
ADMIN_LINK_MS = 72 * 3_600_000


def user_row(uid):
    rows = d1(f"SELECT pass_hash, invited_at, invite_used_at, active FROM users WHERE id = '{uid}'")
    return rows[0] if rows else None


def links_of(uid):
    return d1(f"SELECT token_hash, kind, created_at, expires_at FROM password_tokens WHERE user_id = '{uid}'")


def team_row(ctx, uid):
    rows = [x for x in full_sync(ctx).get("team", []) if x.get("id") == uid]
    return rows[0] if rows else None


def err(r):
    return (r.json or {}).get("error", "")


def invite(p):
    setup()
    mailbox.start()
    sa, r = login(p, SUPER, INITIAL)
    ok(r.status == 200, f"Super Admin signs in ({r.status})")
    by = d1("SELECT name FROM users WHERE id = 'super'")[0]["name"]
    anon = request_context(p)
    gone = []  # ids of members this part deletes (their email_log rows are removed at the end)

    # ---------- preflight + invite on create ----------
    t0 = now_ms()
    r = act(sa, "team.create", {"name": "E2E Lg Invite", "login": INVITE, "role": "staff", "invite": True})
    inv = (r.json or {}).get("id")
    m1 = next_mail(INVITE, 0)
    if not ok(r.status == 200 and inv and m1 is not None, f"preflight: an invite reaches the local mailbox within 10 s ({r.status} {r.json})"):
        print("FAIL the server was not started with the email --var flags: "
              "--var SITE_URL:https://localhost:8787 --var RESEND_API_KEY:local-test-key "
              "--var RESEND_API_URL:http://127.0.0.1:9125/emails (see e2e/README.md)")
        cleanup()
        return
    ok(r.json == {"ok": True, "id": inv, "emailed": True}, f"team.create with invite -> {{ok, id, emailed: true}} ({r.json})")
    ok(m1["from"] == FROM and m1["to"] == [INVITE] and set(m1["body"] or {}) == {"from", "to", "subject", "text"},
       "the invite goes from VK Watches to the new login only, text only")
    ok(m1["subject"] == "VK Watches: your new login", f"invite subject ({m1['subject']})")
    text = m1["text"] or ""
    urls = URL_RE.findall(text)
    ok(len(urls) == 1 and urls[0].startswith(LINK_PREFIX), f"the invite has exactly one link on SITE_URL ({urls})")
    ok("E2E Lg Invite" in text and INVITE in text and "Staff" in text and by in text and "within 3 days" in text
       and "works once" in text and text.strip().endswith("VK Watches"),
       "the invite names the person, their login, the role, the Super Admin, single use and 3 days")
    tok1 = mailbox.token_of(m1)
    rows = links_of(inv)
    ok(len(rows) == 1 and rows[0]["kind"] == "admin" and rows[0]["expires_at"] - rows[0]["created_at"] == ADMIN_LINK_MS,
       f"the invite link is an 'admin' link that works for 72 hours ({rows})")
    ok(rows and tok1 and rows[0]["token_hash"] == hashlib.sha256(tok1.encode()).hexdigest(), "only the SHA-256 of the token is stored")
    u = user_row(inv)
    ok(u and u["pass_hash"] is None and (u["invited_at"] or 0) >= t0 and u["invite_used_at"] is None,
       f"the invited login has no password and invited_at set ({u and {k: v for k, v in u.items() if k != 'pass_hash'}})")
    det = d1(f"SELECT detail FROM audit_log WHERE action = 'team.create' AND target = '{inv}'")
    ok(det and json.loads(det[0]["detail"]).get("invite") is True, f"audit team.create records invite: true ({det})")
    _, r = login(p, INVITE, PW)
    ok(r.status == 401, f"the invited login can't sign in before choosing a password ({r.status})")
    row = team_row(sa, inv)
    ok(row and row.get("invitedAt") == u["invited_at"] and row.get("inviteUsedAt") is None,
       f"sync team row: invitedAt set, inviteUsedAt null ({row and {k: row.get(k) for k in ('invitedAt', 'inviteUsedAt')}})")
    r = link_check(anon, tok1)
    ok(r.status == 200 and (r.json or {}).get("firstTime") is True and (r.json or {}).get("name") == "E2E Lg Invite"
       and (r.json or {}).get("login") == INVITE, f"the link check answers firstTime: true with the name ({r.json})")

    # ---------- invite again: the older link stops working ----------
    clear_limits()
    before = mail_count(INVITE)
    r = act(sa, "team.sendLink", {"id": inv})
    ok(r.status == 200 and r.json == {"ok": True, "kind": "invite", "emailed": True}, f"team.sendLink for a pending invite -> kind invite ({r.status} {r.json})")
    m2 = next_mail(INVITE, before)
    tok2 = mailbox.token_of(m2)
    ok(m2 is not None and m2["subject"] == "VK Watches: your new login" and tok2 and tok2 != tok1, "a new invite email with a new link")
    ok(link_check(anon, tok1).status == 400 and link_check(anon, tok2).status == 200, "the older invite link stops working, the new one works")
    u2 = user_row(inv)
    ok(u2["invited_at"] >= u["invited_at"] and u2["pass_hash"] is None, "invited_at moves to the new invite")

    # ---------- the invited person chooses a password ----------
    before = mail_count(INVITE)
    r = set_pw(anon, tok2, PW)
    ok(r.status == 200 and r.json == {"ok": True, "login": INVITE}, f"set-password with the invite link -> 200 ({r.status} {r.json})")
    u3 = user_row(inv)
    ok(u3["pass_hash"] and u3["invite_used_at"] and u3["invited_at"] == u2["invited_at"], "the password is stored and invite_used_at is set")
    row = team_row(sa, inv)
    ok(row and row.get("inviteUsedAt") == u3["invite_used_at"] and row.get("invitedAt") == u3["invited_at"],
       f"sync team row shows inviteUsedAt ({row and {k: row.get(k) for k in ('invitedAt', 'inviteUsedAt')}})")
    team = full_sync(sa).get("team", [])
    ok(team and all("passHash" not in x and "pass_hash" not in x for x in team), "no team row in sync carries a password hash")
    st, r = login(p, INVITE, PW)
    ok(r.status == 200, f"the invited person signs in with their password ({r.status})")
    time.sleep(1.5)
    ok(mail_count(INVITE) == before, "no 'password changed' email after using an invite")
    ok(link_check(anon, tok2).status == 400, "the used invite link stops working")

    # ---------- reset link for a member with a password ----------
    clear_limits()
    before = mail_count(INVITE)
    r = act(sa, "team.sendLink", {"id": inv})
    ok(r.status == 200 and r.json == {"ok": True, "kind": "reset", "emailed": True}, f"team.sendLink for a member with a password -> kind reset ({r.json})")
    m3 = next_mail(INVITE, before)
    text = (m3 or {}).get("text") or ""
    urls = URL_RE.findall(text)
    ok(m3 is not None and m3["subject"] == "VK Watches: set a new password", f"reset link subject ({m3 and m3['subject']})")
    ok(len(urls) == 1 and urls[0].startswith(LINK_PREFIX) and INVITE in text and "3 days" in text and by in text,
       "the reset link email has one link, the login, 3 days and who sent it")
    tok3 = mailbox.token_of(m3)
    rows = links_of(inv)
    ok(len(rows) == 1 and rows[0]["kind"] == "admin" and rows[0]["expires_at"] - rows[0]["created_at"] == ADMIN_LINK_MS,
       "it is a 72-hour 'admin' link")
    r = link_check(anon, tok3)
    ok(r.status == 200 and (r.json or {}).get("firstTime") is False, f"its link check answers firstTime: false ({r.json})")
    u4 = user_row(inv)
    ok(u4["invited_at"] == u3["invited_at"] and u4["invite_used_at"] == u3["invite_used_at"], "a reset link leaves the invite times alone")
    kinds = [json.loads(x["detail"]).get("kind") for x in d1(
        f"SELECT detail FROM audit_log WHERE action = 'team.sendLink' AND target = '{inv}' ORDER BY id")]
    ok(kinds == ["invite", "reset"], f"audit team.sendLink records the kind ({kinds})")
    ok(api(st, "GET", "/api/auth/me", origin=None).status == 200, "sending a reset link does not sign the member out")

    # ---------- who can send what ----------
    r = act(sa, "team.create", {"name": "E2E Lg Id", "login": ID_LOGIN, "role": "accounts", "invite": True})
    ok(r.status == 400 and err(r) == "Use an email address to send an invite.", f"invite for a login ID -> 400 ({r.status} {r.json})")
    ok(not d1(f"SELECT 1 AS x FROM users WHERE login = '{ID_LOGIN}'"), "... and no login is made")
    r = act(sa, "team.create", {"name": "E2E Lg Id", "login": ID_LOGIN, "role": "accounts", "invite": False})
    ok(r.status == 400, f"no invite and no password -> 400 ({r.status} {r.json})")
    r = act(sa, "team.create", {"name": "E2E Lg Id", "login": ID_LOGIN, "role": "accounts", "password": PW})
    id_id = (r.json or {}).get("id")
    ok(r.status == 200 and r.json == {"ok": True, "id": id_id}, f"a login ID with a typed password is made as before ({r.json})")
    r = act(sa, "team.sendLink", {"id": id_id})
    ok(r.status == 400 and err(r) == "This login has no email address. Use New password instead.", f"team.sendLink for a login ID -> 400 ({r.status} {r.json})")
    r = act(st, "team.sendLink", {"id": inv})
    ok(r.status == 403, f"staff calling team.sendLink -> 403 ({r.status})")
    r = act(st, "team.create", {"name": "E2E Lg X", "login": INVITE2, "role": "staff", "invite": True})
    ok(r.status == 403, f"staff calling team.create with invite -> 403 ({r.status})")
    r = act(sa, "team.sendLink", {"id": "no-such-login"})
    ok(r.status == 404, f"team.sendLink for a deleted login -> 404 ({r.status})")

    # ---------- 5 emails per member per hour ----------
    r = act(sa, "team.create", {"name": "E2E Lg Rate", "login": RATE, "role": "accounts", "password": PW})
    rate_id = (r.json or {}).get("id")
    rs = [act(sa, "team.sendLink", {"id": rate_id}) for _ in range(6)]
    ok([x.status for x in rs[:5]] == [200] * 5, f"5 links to one member within an hour -> 200 ({[x.status for x in rs]})")
    ok(rs[5].status == 429 and err(rs[5]).startswith("Too many emails to this login. Wait ") and err(rs[5]).endswith(" minutes."),
       f"the 6th -> 429 'Too many emails to this login' ({rs[5].status} {rs[5].json})")
    ok(len(mailbox.wait_for(RATE, 5, 5)) == 5, "... and only 5 emails were sent")
    time.sleep(1)
    ok(mail_count(RATE) == 5, f"no 6th email ({mail_count(RATE)})")

    # ---------- turned off, login changed, deleted ----------
    r = act(sa, "team.create", {"name": "E2E Lg Haspw", "login": HASPW, "role": "staff", "password": PW})
    hp = (r.json or {}).get("id")
    ok(r.status == 200 and hp, f"member {HASPW} made ({r.status})")
    r = act(sa, "team.sendLink", {"id": hp})
    ok(r.status == 200, f"the mail-user lock of one member does not block another ({r.status})")
    tok = mailbox.token_of(next_mail(HASPW, 0))
    clear_limits()
    ok(link_check(anon, tok).status == 200, "the member's link works")
    r = act(sa, "team.update", {"id": hp, "name": "E2E Lg Haspw", "login": HASPW, "role": "staff", "active": False})
    ok(r.status == 200, f"the member is turned off ({r.status})")
    ok(link_check(anon, tok).status == 400 and not links_of(hp), "turned off: the open link stops working and its row is gone")
    r = act(sa, "team.sendLink", {"id": hp})
    ok(r.status == 409 and err(r) == "This login is turned off. Turn it on first.", f"team.sendLink while turned off -> 409 ({r.status} {r.json})")
    act(sa, "team.update", {"id": hp, "name": "E2E Lg Haspw", "login": HASPW, "role": "staff", "active": True})
    ok(link_check(anon, tok).status == 400, "... and it stays invalid after turning the login on again")

    clear_limits()
    before = mail_count(HASPW)
    act(sa, "team.sendLink", {"id": hp})
    tok = mailbox.token_of(next_mail(HASPW, before))
    ok(link_check(anon, tok).status == 200, "a new link works")
    r = act(sa, "team.update", {"id": hp, "name": "E2E Lg Haspw", "login": HASPW, "role": "staff", "active": True})
    ok(r.status == 200 and link_check(anon, tok).status == 200 and links_of(hp), "saving without changing the login keeps the link")
    r = act(sa, "team.update", {"id": hp, "name": "E2E Lg Haspw", "login": RENAMED, "role": "staff", "active": True})
    ok(r.status == 200, f"the login ID is changed ({r.status})")
    ok(link_check(anon, tok).status == 400 and not links_of(hp), "login changed: the old link stops working and its row is gone")

    clear_limits()
    r = act(sa, "team.sendLink", {"id": hp})
    m = next_mail(RENAMED, 0)
    tok = mailbox.token_of(m)
    ok(r.status == 200 and m is not None and m["to"] == [RENAMED], "the next link goes to the new email")
    ok(link_check(anon, tok).status == 200, "... and works")
    r = act(sa, "team.delete", {"id": hp})
    gone.append(hp)
    ok(r.status == 200, f"the member is deleted ({r.status})")
    ok(link_check(anon, tok).status == 400, "deleted: the link stops working")
    ok(d1(f"SELECT COUNT(*) AS n FROM password_tokens WHERE user_id = '{hp}'")[0]["n"] == 0, "... and no password_tokens row is left")

    # ---------- a typed password ends a pending invite ----------
    clear_limits()
    r = act(sa, "team.create", {"name": "E2E Lg Invite3", "login": INVITE3, "role": "accounts", "invite": True})
    i3 = (r.json or {}).get("id")
    tok = mailbox.token_of(next_mail(INVITE3, 0))
    ok(r.status == 200 and tok, f"another invite is sent ({r.status})")
    r = act(sa, "team.password", {"id": i3, "password": PW})
    ok(r.status == 200, f"the Super Admin types a password for them instead ({r.status})")
    u = user_row(i3)
    ok(u["pass_hash"] and u["invited_at"] is None and u["invite_used_at"] is None, "the pending invite is cleared (invited_at null)")
    row = team_row(sa, i3)
    ok(row and row.get("invitedAt") is None and row.get("inviteUsedAt") is None, "sync shows no invite for them")
    ok(link_check(anon, tok).status == 400, "the invite link stops working")
    r = act(sa, "team.sendLink", {"id": i3})
    ok(r.status == 200 and (r.json or {}).get("kind") == "reset", f"team.sendLink now sends a reset link ({r.json})")
    u = user_row(inv)
    r = act(sa, "team.password", {"id": inv, "password": PW})
    ok(r.status == 200 and user_row(inv)["invited_at"] == u["invited_at"], "a typed password keeps the times of an invite already used")

    # ---------- a failed send ----------
    mailbox.fail_next(1)
    r = act(sa, "team.create", {"name": "E2E Lg Invite2", "login": INVITE2, "role": "staff", "invite": True})
    i2 = (r.json or {}).get("id")
    ok(r.status == 200 and r.json == {"ok": True, "id": i2, "emailed": False}, f"the mail server fails -> create answers emailed: false ({r.json})")
    logs = d1(f"SELECT ok, status, kind FROM email_log WHERE user_id = '{i2}'")
    ok(logs == [{"ok": 0, "status": 500, "kind": "invite"}], f"email_log records the failed attempt with ok 0 ({logs})")
    ok(user_row(i2)["invited_at"] is not None, "the login is still made, with a pending invite")
    mailbox.fail_next(1)
    r = act(sa, "team.sendLink", {"id": i2})
    ok(r.status == 200 and r.json == {"ok": True, "kind": "invite", "emailed": False}, f"team.sendLink with a failing mail server -> emailed: false ({r.json})")
    r = act(sa, "team.sendLink", {"id": i2})
    m = next_mail(INVITE2, 0)
    ok(r.status == 200 and (r.json or {}).get("emailed") is True and m is not None, "Resend invite works once the mail server is back")

    # ---------- daily cap (80 emails in 24 hours) ----------
    d1("WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 79) "
       f"INSERT INTO email_log (at, kind, user_id, ok, status) SELECT {now_ms()}, 'link', 'e2e-cap', 1, 200 FROM n")
    before = len(mailbox.mails())
    r = act(sa, "team.sendLink", {"id": i3})
    ok(r.status == 429 and err(r).startswith("Today's email limit is reached."), f"with 80 emails today, team.sendLink -> 429 ({r.status} {r.json})")
    r = act(sa, "team.create", {"name": "E2E Lg Capped", "login": CAPPED, "role": "staff", "invite": True})
    ok(r.status == 429 and "type a password instead" in err(r), f"... and an invite on create -> 429 ({r.status} {r.json})")
    ok(not d1(f"SELECT 1 AS x FROM users WHERE login = '{CAPPED}'"), "... without making the login")
    r = act(sa, "team.create", {"name": "E2E Lg Capped Pw", "login": CAPPED_PW, "role": "staff", "password": PW})
    ok(r.status == 200, f"a typed password still works while the cap is reached ({r.status})")
    time.sleep(1)
    ok(len(mailbox.mails()) == before, "no email is sent while capped")
    d1("DELETE FROM email_log WHERE user_id = 'e2e-cap'")

    links = [u for x in mailbox.mails() for u in URL_RE.findall(x["text"] or "")]
    ok(links and all(u.startswith(LINK_PREFIX) for u in links), f"every link mailed in this run starts with {LINK_PREFIX} ({len(links)} links)")
    ok(all(x["to"] and all(t.endswith("@example.com") for t in x["to"]) for x in mailbox.mails()), "every email went to an @example.com address")
    if gone:
        d1("DELETE FROM email_log WHERE user_id IN (" + ", ".join(f"'{g}'" for g in gone) + ")")
    cleanup()


PARTS = {"security": security, "reset": reset, "invite": invite}

if PART not in PARTS:
    print(f"Unknown part {PART!r}. Use one of: {', '.join(PARTS)}")
    sys.exit(2)

with sync_playwright() as p:
    print(f"api_logins --part {PART} against {BASE}")
    PARTS[PART](p)

finish()
