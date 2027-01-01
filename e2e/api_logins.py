"""Admin login rules and customer sign-up, run against `wrangler dev` with local D1.

    python e2e/api_logins.py https://localhost:8787 --part security

Parts:
  security  30-day admin sessions (F17), 12-character minimum for new or changed passwords (F18),
            8-character minimum for new access codes (F19), the visitor sees the name typed in this
            visit while the panel keeps the saved name (F4), and customer sign-up end to end with a
            returning mobile number (visits, first visit ended, My list kept).

Works on a database other suites already used: it resets the Super Admin to the first-login
secret and removes its own rows (logins e2e-lg-...@example.com and e2e.lg.id, mobiles 91234001xx)
before starting and at the end.
"""
import base64
import hashlib
import hmac
import json
import os
import sys
import time

from lib import BASE, api, d1, dev_var, finish, ok, request_context, sync_playwright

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
    d1(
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


PARTS = {"security": security}

if PART not in PARTS:
    print(f"Unknown part {PART!r}. Use one of: {', '.join(PARTS)}")
    sys.exit(2)

with sync_playwright() as p:
    print(f"api_logins --part {PART} against {BASE}")
    PARTS[PART](p)

finish()
