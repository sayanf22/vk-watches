"""Stage 2 checks: admin 404 gate, sign-in, lockout, CSRF, cookies, customer access, cron expiry, headers.

Needs a FRESH local database (the first Super Admin sign-in uses SUPER_ADMIN_INITIAL_PASSWORD):
    powershell -File scripts/reset-local-db.ps1
    powershell -File scripts/wrangler-local.ps1 dev --port 8787 --local-protocol https   (background)
    python e2e/api_security.py https://localhost:8787
"""
import http.client
import ipaddress
import json
import ssl
import time
from urllib.parse import urlsplit

from lib import BASE, Res, api, browser, context, d1, dev_var, finish, ok, request_context, sync_playwright

SUPER = "vkwatches8@gmail.com"
INITIAL = dev_var("SUPER_ADMIN_INITIAL_PASSWORD")
NEW_PW = "Changed-Pass-2026"
WRONG = "Wrong login ID or password."


def cookie(res, name):
    return next((c for c in res.set_cookies if c.startswith(name + "=")), "")


def limit_key(ip):
    """Same rule as src/server/ipkey.ts: IPv4 as is, IPv6 as its /64, IPv4-mapped as IPv4."""
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if a.version == 4:
        return str(a)
    if a.ipv4_mapped:
        return str(a.ipv4_mapped)
    return ":".join(format(int(h, 16), "x") for h in a.exploded.split(":")[:4]) + "::/64"


def act_(ctx, type_, input_):
    return api(ctx, "POST", "/api/admin/action", {"type": type_, "input": input_})


def login_with_cookie(p, login, password, cookie_header):
    """Sign-in from a fresh client that sends exactly this Cookie header."""
    ctx = request_context(p)
    return Res(ctx.fetch(BASE + "/api/auth/login", method="POST", data=json.dumps({"login": login, "password": password}),
                         headers={"origin": BASE, "content-type": "application/json", "cookie": cookie_header}))


def post_chunked(path, data):
    """POSTs JSON bytes in chunks with no Content-Length (Playwright can't do that); returns the status."""
    u = urlsplit(BASE)
    conn = http.client.HTTPSConnection(u.hostname, u.port, context=ssl._create_unverified_context(), timeout=30)
    conn.request("POST", path, body=iter([data[i:i + 1024] for i in range(0, len(data), 1024)]),
                 headers={"origin": BASE, "content-type": "application/json"})
    status = conn.getresponse().status
    conn.close()
    return status


def run_cron(ctx):
    for path in ("/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*", "/cdn-cgi/handler/scheduled?cron=*/15+*+*+*+*"):
        r = api(ctx, "GET", path, origin=None)
        if r.status == 200:
            return path
    return None


with sync_playwright() as p:
    anon = request_context(p)

    # Security headers
    r = api(anon, "GET", "/", origin=None)
    ok("frame-ancestors 'none'" in r.headers.get("content-security-policy", ""), "GET / has the CSP header")
    ok(r.headers.get("x-frame-options") == "DENY", "GET / has X-Frame-Options: DENY")
    ok(r.headers.get("x-content-type-options") == "nosniff", "GET / has X-Content-Type-Options")

    # Admin 404 gate without a cookie
    ok(api(anon, "GET", "/vk-admin", origin=None).status == 200, "/vk-admin (login page) is 200 without a cookie")
    for page in ("/vk-admin/home", "/vk-admin/settings"):
        r = api(anon, "GET", page, origin=None)
        ok(r.status == 404 and "no-store" in r.headers.get("cache-control", ""), f"{page} is 404 (no-store) without a cookie")

    # CSRF
    r = api(anon, "POST", "/api/auth/login", {"login": SUPER, "password": INITIAL}, origin="https://evil.example")
    ok(r.status == 403, f"login with Origin https://evil.example is 403 (got {r.status})")
    r = api(anon, "POST", "/api/auth/login", {"login": SUPER, "password": INITIAL}, origin=None)
    ok(r.status == 403, f"login with no Origin and no Sec-Fetch-Site is 403 (got {r.status})")

    # First Super Admin sign-in uses the secret, then stores the hash
    ok(d1("SELECT pass_hash FROM users WHERE id='super'")[0]["pass_hash"] is None, "Super Admin starts with no password hash")
    a = request_context(p)
    r = api(a, "POST", "/api/auth/login", {"login": SUPER, "password": INITIAL})
    ok(r.status == 200 and r.json and r.json.get("role") == "super", f"first Super Admin login with the secret works ({r.status})")
    ok(r.json and r.json.get("login") == SUPER, "login response includes the login")
    c = cookie(r, "__Host-vk_a")
    flags = [f.strip().lower() for f in c.split(";")]
    ok(bool(c), "admin cookie is named __Host-vk_a")
    ok("httponly" in flags and "secure" in flags and "samesite=lax" in flags and "path=/" in flags, f"admin cookie flags: {c.split(';', 1)[-1].strip()}")
    ok(not any(f.startswith("max-age") or f.startswith("expires") for f in flags), "admin cookie ends with the browser (no Max-Age)")
    ph = d1("SELECT pass_hash FROM users WHERE id='super'")[0]["pass_hash"]
    ok(bool(ph) and ph.startswith("pbkdf2-sha256$20000$"), "users.pass_hash is stored after the first login")

    me = api(a, "GET", "/api/auth/me", origin=None)
    ok(me.status == 200 and me.json.get("login") == SUPER, "GET /api/auth/me returns the session")
    ok("no-store" in me.headers.get("cache-control", ""), "API responses are no-store")
    ok("default-src 'self'" in me.headers.get("content-security-policy", ""), "API responses carry the CSP")
    for page in ("/vk-admin/home", "/vk-admin/settings"):
        r = api(a, "GET", page, origin=None)
        ok(r.status == 200, f"{page} is 200 with an admin cookie ({r.status})")

    b2 = request_context(p)
    r = api(b2, "POST", "/api/auth/login", {"login": SUPER, "password": INITIAL})
    ok(r.status == 200, f"second login with the same password works via the stored hash ({r.status})")

    # Browser: login page has no demo logins; Change password in the sidebar works
    br = browser(p)
    bc = context(br, viewport={"width": 1440, "height": 900})
    bc.add_init_script("for (const r of ['super','staff','accounts']) localStorage.setItem('vk.guide.seen.' + r, '1')")
    pg = bc.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE + "/vk-admin", wait_until="load")
    pg.wait_for_selector("#admin-id", timeout=20000)
    body = pg.locator("body").inner_text()
    ok("Demo logins" not in body and "demo1234" not in body, "admin login page shows no demo logins")
    pg.fill("#admin-id", SUPER)
    pg.fill("#admin-pw", INITIAL)
    pg.click("button[type=submit]")
    try:
        pg.wait_for_url("**/vk-admin/home", timeout=15000)
        ok(True, "browser sign-in opens /vk-admin/home")
    except Exception:
        ok(False, f"browser sign-in opens /vk-admin/home (at {pg.url})")
    side = pg.locator("aside").get_by_role("button", name="Change password")
    ok(side.count() == 1, "sidebar has a Change password button")
    side.click()
    dlg = pg.get_by_role("dialog", name="Change password")
    dlg.locator("input[autocomplete=current-password]").fill(INITIAL)
    dlg.locator("input[autocomplete=new-password]").nth(0).fill(NEW_PW)
    dlg.locator("input[autocomplete=new-password]").nth(1).fill(NEW_PW)
    dlg.locator("button[type=submit]").click()
    try:
        pg.get_by_text("Password changed").first.wait_for(timeout=10000)
        ok(True, "Change password dialog saves the new password")
    except Exception:
        ok(False, "Change password dialog saves the new password")
    ok(api(a, "GET", "/api/auth/me", origin=None).status == 401, "'Log out my other devices' ended the other session")
    ok(api(request_context(p), "POST", "/api/auth/login", {"login": SUPER, "password": NEW_PW}).status == 200, "login with the new password works")
    ok(api(request_context(p), "POST", "/api/auth/login", {"login": SUPER, "password": INITIAL}).status == 401, "the initial secret no longer works")
    ok(not errors, f"no page errors in the panel {errors[:2]}")
    br.close()

    # Lockout: 5 wrong passwords, then "Too many tries"
    d = request_context(p)
    first = None
    for i in range(5):
        r = api(d, "POST", "/api/auth/login", {"login": SUPER, "password": f"wrong-{i}"})
        first = first or r
    r6 = api(d, "POST", "/api/auth/login", {"login": SUPER, "password": NEW_PW})
    ok(first.status == 401 and first.json.get("error") == WRONG, f"wrong password -> 401 '{WRONG}'")
    ok(r6.status == 429 and "Too many tries" in r6.json.get("error", "") and r6.json.get("retryInSeconds", 0) > 0,
       f"6th try -> 429 Too many tries with retryInSeconds ({r6.status} {r6.json})")
    u = api(d, "POST", "/api/auth/login", {"login": "nobody@example.com", "password": "whatever-123"})
    ok(u.status == first.status and u.json.get("error") == first.json.get("error"), "unknown login gives the same status and message as a wrong password")

    # The login lock is per login and IP: wrong tries from elsewhere don't lock the Super Admin out here.
    keys = [x["key"] for x in d1(f"SELECT key FROM auth_failures WHERE key LIKE 'login:{SUPER}%'")]
    seen_ip = d1(f"SELECT ip FROM audit_log WHERE action = 'login.fail' AND target = '{SUPER}' ORDER BY rowid DESC LIMIT 1")[0]["ip"]
    ok(keys == [f"login:{SUPER}|{limit_key(seen_ip)}"], f"the login lock key holds the IP, IPv6 as its /64 ({keys}, audit ip {seen_ip})")
    d1(f"DELETE FROM auth_failures WHERE key LIKE 'login:{SUPER}%'; "
       f"INSERT INTO auth_failures (key, count, first_at, locked_until) VALUES ('login:{SUPER}|203.0.113.9', 0, 0, 99999999999999)")
    r = api(request_context(p), "POST", "/api/auth/login", {"login": SUPER, "password": NEW_PW})
    ok(r.status == 200, f"a lock from another IP doesn't block the right password here ({r.status})")
    d1(f"DELETE FROM auth_failures WHERE key = 'login:{SUPER}|203.0.113.9'")

    # Cross-IP cap per login, with the device cookie that keeps the real owner able to sign in.
    dev = request_context(p)
    r = api(dev, "POST", "/api/auth/login", {"login": SUPER, "password": NEW_PW})
    dc = cookie(r, "__Host-vk_d")
    dflags = [f.strip().lower() for f in dc.split(";")]
    age = next((int(f.split("=", 1)[1]) for f in dflags if f.startswith("max-age=")), 0)
    ok(r.status == 200 and bool(dc), f"a successful sign-in sets the device cookie __Host-vk_d ({r.status})")
    ok("httponly" in dflags and "secure" in dflags and "samesite=lax" in dflags and "path=/" in dflags and abs(age - 15552000) < 5,
       f"device cookie flags: {dc.split(';', 1)[-1].strip()}")
    dval = dc.split(";", 1)[0].split("=", 1)[1]
    ok(dval.startswith("super.") and len(dval.split(".")) == 3, f"device cookie is bound to the user id ({dval[:20]}...)")
    r = act_(dev, "team.create", {"name": "E2E Sec Staff", "login": "e2e-sec-staff", "role": "staff", "password": "E2e-Sec-Pass-1"})
    ok(r.status == 200, f"made a staff login for the device check ({r.status})")
    st = request_context(p)
    r = api(st, "POST", "/api/auth/login", {"login": "e2e-sec-staff", "password": "E2e-Sec-Pass-1"})
    sval = cookie(r, "__Host-vk_d").split(";", 1)[0].split("=", 1)[-1]
    ok(r.status == 200 and bool(sval), "the staff sign-in gets its own device cookie")
    now_ms = int(time.time() * 1000)
    d1("DELETE FROM auth_failures WHERE key LIKE 'login%'; "
       f"INSERT INTO auth_failures (key, count, first_at, locked_until) VALUES ('login-all:{SUPER}', 29, {now_ms}, 0)")
    r = api(request_context(p), "POST", "/api/auth/login", {"login": SUPER, "password": "wrong-from-elsewhere"})
    row = d1(f"SELECT locked_until FROM auth_failures WHERE key = 'login-all:{SUPER}'")
    ok(r.status == 429 and row and row[0]["locked_until"] > now_ms + 3_000_000,
       f"the 30th wrong password in an hour from any IP locks the login for an hour ({r.status} {row})")
    r = api(request_context(p), "POST", "/api/auth/login", {"login": SUPER, "password": NEW_PW})
    ok(r.status == 429 and "Too many tries" in (r.json or {}).get("error", ""), f"while locked, a new browser waits even with the right password ({r.status})")
    r = api(dev, "POST", "/api/auth/login", {"login": SUPER, "password": NEW_PW})
    ok(r.status == 200, f"a browser with the Super Admin's device cookie still signs in ({r.status})")
    bad = dval[:-1] + ("A" if dval[-1] != "A" else "B")
    r = login_with_cookie(p, SUPER, NEW_PW, f"__Host-vk_d={bad}")
    ok(r.status == 429, f"a tampered device cookie is not trusted ({r.status})")
    r = login_with_cookie(p, SUPER, NEW_PW, f"__Host-vk_d={sval}")
    ok(r.status == 429, f"another login's device cookie does not open the Super Admin's lock ({r.status})")
    sid = d1("SELECT id FROM users WHERE login = 'e2e-sec-staff'")[0]["id"]

    # A device cookie only counts while the password it was issued under is unchanged.
    def behind_lock(password, value):
        """Status of a sign-in with this device cookie while the staff login's cross-IP lock is on."""
        d1("INSERT OR REPLACE INTO auth_failures (key, count, first_at, locked_until) "
           f"VALUES ('login-all:e2e-sec-staff', 0, {now_ms}, {now_ms + 3_600_000})")
        r = login_with_cookie(p, "e2e-sec-staff", password, f"__Host-vk_d={value}")
        if r.status == 429 and (r.json or {}).get("retryInSeconds") == 60:  # the local 20-a-minute limit
            time.sleep(62)
            r = login_with_cookie(p, "e2e-sec-staff", password, f"__Host-vk_d={value}")
        return r.status

    s = behind_lock("E2e-Sec-Pass-1", sval)
    ok(s == 200, f"the staff device cookie passes the lock while the password is unchanged ({s})")
    r = api(st, "POST", "/api/auth/password", {"current": "E2e-Sec-Pass-1", "next": "E2e-Sec-Pass-2"})
    nval = cookie(r, "__Host-vk_d").split(";", 1)[0].split("=", 1)[-1]
    ok(r.status == 200 and bool(nval), f"changing your password renews this browser's device cookie ({r.status})")
    s = behind_lock("E2e-Sec-Pass-2", sval)
    ok(s == 429, f"a device cookie from before the password change is not trusted ({s})")
    s = behind_lock("E2e-Sec-Pass-2", nval)
    ok(s == 200, f"the browser that changed the password stays trusted ({s})")
    ok(act_(dev, "team.password", {"id": sid, "password": "E2e-Sec-Pass-3"}).status == 200, "Super Admin resets the staff password")
    s = behind_lock("E2e-Sec-Pass-3", nval)
    ok(s == 429, f"after a reset by the Super Admin the older device cookie is not trusted ({s})")

    ok(act_(dev, "team.delete", {"id": sid}).status == 200, "removed the staff login again")
    d1("DELETE FROM auth_failures WHERE key LIKE 'login%'")

    rows = d1("SELECT action, COUNT(*) AS n FROM audit_log GROUP BY action")
    counts = {x["action"]: x["n"] for x in rows}
    ok(counts.get("login", 0) >= 3 and counts.get("login.fail", 0) >= 5, f"audit_log has login rows {counts}")

    # Customer access
    code = d1("SELECT code FROM access_codes WHERE type='regular'")[0]["code"]
    cu = request_context(p)
    r = api(cu, "POST", "/api/access/check", {"code": code})
    ok(r.status == 200 and r.json == {"ok": True}, "valid access code -> ok")
    s = post_chunked("/api/access/check", json.dumps({"code": code}).encode())
    ok(s == 200, f"a small chunked body (no Content-Length) is read ({s})")
    s = post_chunked("/api/access/check", json.dumps({"code": code, "pad": "x" * 5000}).encode())
    ok(s == 413, f"a 5,000-byte chunked body to /api/access/check -> 413 ({s})")
    r = api(cu, "POST", "/api/access/enter", {"code": code, "name": "Test Customer", "mobile": "9876543210"})
    ok(r.status == 200 and bool(cookie(r, "__Host-vk_c")), f"enter sets __Host-vk_c ({r.status})")
    cc = [f.strip().lower() for f in cookie(r, "__Host-vk_c").split(";")]
    ok("httponly" in cc and "secure" in cc and "samesite=lax" in cc, "customer cookie is HttpOnly, Secure, SameSite=Lax")
    s = r.json or {}
    ok(s.get("expiresAt", 0) - s.get("startedAt", 0) == 7_200_000, "customer session lasts exactly 2 hours")
    r = api(cu, "GET", "/api/access/session", origin=None)
    ok(r.json and r.json.get("session") and r.json["session"].get("sessionId") == s.get("sessionId"), "GET /api/access/session returns that session")
    r = api(cu, "POST", "/api/access/enter", {"code": code, "name": "Other Name", "mobile": "9876543210"})
    s2 = r.json or {}
    n = d1("SELECT COUNT(*) AS n, MAX(visits) AS v FROM customers WHERE mobile='9876543210'")[0]
    ok(n["n"] == 1 and n["v"] == 2 and s2.get("name") == "Other Name", "entering again with the same mobile reuses the customer; the visitor sees the name typed now")
    saved = d1(f"SELECT c.name AS cname, s.name AS sname, s.typed_name AS tname FROM customers c, sessions s "
               f"WHERE c.mobile='9876543210' AND s.id='{s2.get('sessionId')}'")[0]
    ok(saved == {"cname": "Test Customer", "sname": "Test Customer", "tname": "Other Name"},
       f"the saved name stays on the customer and the session row; the typed name is kept apart {saved}")
    old = d1(f"SELECT end_reason FROM sessions WHERE id='{s.get('sessionId')}'")[0]
    ok(old["end_reason"] == "logout", "the earlier visit's session was ended")

    # Cron expiry
    past = int(time.time() * 1000) - 60_000
    d1(f"UPDATE sessions SET expires_at = {past} WHERE id = '{s2.get('sessionId')}'")
    used = run_cron(anon)
    ok(used is not None, f"local cron URL answered ({used})")
    row = d1(f"SELECT end_reason, ended_at FROM sessions WHERE id='{s2.get('sessionId')}'")[0]
    ok(row["end_reason"] == "expired" and row["ended_at"] == past, f"cron marked the session expired {row}")
    r = api(cu, "GET", "/api/access/session", origin=None)
    ok(r.json == {"session": None, "ended": "expired"}, f"session endpoint reports ended 'expired' ({r.json})")

    # Wrong access codes lock the IP
    w = request_context(p)
    res = [api(w, "POST", "/api/access/check", {"code": f"WRONG{i}"}) for i in range(5)]
    ok(all(x.json.get("reason") == "invalid" for x in res[:4]), "wrong codes 1-4 -> invalid")
    ok(res[4].json.get("reason") == "locked" and res[4].json.get("retryInSeconds", 0) > 0, f"5th wrong code -> locked ({res[4].json})")
    r = api(w, "POST", "/api/access/check", {"code": code})
    ok(r.json.get("reason") == "locked", "even the right code waits while locked")

    # Unknown API path and settings
    ok(api(anon, "GET", "/api/nope", origin=None).status == 404, "unknown /api path -> 404 JSON")
    r = api(anon, "GET", "/api/public/settings", origin=None)
    ok(r.status == 200 and r.json.get("phone") == "8169506665" and "max-age=60" in r.headers.get("cache-control", ""), "public settings are served with max-age=60")

finish()
