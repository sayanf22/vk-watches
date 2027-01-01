"""Data API checks against `wrangler dev` with local D1.

    python e2e/api_data.py https://localhost:8787 --part people

Parts:
  people   stage 3: sync, roles, customers, catalogue price tiers, settings, sessions, codes,
           warehouses/categories/brands/payment modes, team logins, the saved "My list" per mobile
           number, and a browser spot check of the converted admin pages.
  products stage 4: photo upload to the media D1 (dedupe, type and size checks, caching),
           product.save / product.delete, stock add / remove / move / set, Sold out in the
           customer catalogue, roles, and the Products and Stock pages in the browser.
  money    stage 5: sales (Paid / Not paid / mark paid), returns, idempotent retries, refused sales and
           returns, Money Manager entries, transfers, accounts, categories, budgets, repeating entries
           with the local cron, balances, roles, and Sales / Customers / Money Manager in the browser.

Works on a database that api_security.py already used: it resets the Super Admin to the
first-login secret and removes its own e2e rows before starting.
"""
import base64
import hashlib
import io
import json
import os
import sys
import time

from lib import BASE, Res, api, browser, context, d1, dev_var, finish, ok, request_context, sync_playwright

PART = sys.argv[sys.argv.index("--part") + 1] if "--part" in sys.argv else "people"
SUPER = "vkwatches8@gmail.com"
INITIAL = dev_var("SUPER_ADMIN_INITIAL_PASSWORD")
STAFF_LOGIN = "e2e-staff@example.com"
ACC_LOGIN = "e2e.accounts"
PW = "E2e-Password-1"
MOB_TWICE = "9123400001"
MOB_RES = "9123400002"
MOB_A = "9123400003"
MOB_B = "9123400004"
MOB_ADMIN = "9123400005"
MOB_GONE = "9123400008"
MOBILES = [MOB_TWICE, MOB_RES, MOB_A, MOB_B, MOB_ADMIN, MOB_GONE]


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


def sync(ctx, seq=None, cursors=None):
    q = []
    if seq is not None:
        q.append(f"seq={seq}")
    if cursors:
        q.append("c=" + base64.urlsafe_b64encode(json.dumps(cursors).encode()).decode().rstrip("="))
    return api(ctx, "GET", "/api/admin/sync" + ("?" + "&".join(q) if q else ""), origin=None)


def enter(ctx, code, name, mobile):
    for _ in range(3):
        r = api(ctx, "POST", "/api/access/enter", {"code": code, "name": name, "mobile": mobile})
        if r.status == 429:
            time.sleep(62)
            continue
        return r
    return r


def code_of(t):
    return d1(f"SELECT code FROM access_codes WHERE type='{t}'")[0]["code"]


def setup():
    mobiles = ",".join(f"'{m}'" for m in MOBILES)
    d1(
        "DELETE FROM auth_failures; "
        "UPDATE users SET pass_hash = NULL WHERE id = 'super'; "
        "DELETE FROM users WHERE login LIKE 'e2e%'; "
        "DELETE FROM customer_lists; "
        f"DELETE FROM customers WHERE mobile IN ({mobiles}); "
        "DELETE FROM stock WHERE product_id IN (SELECT id FROM products WHERE code LIKE 'E2EP-%'); "
        "DELETE FROM products WHERE code LIKE 'E2EP-%'; "
        "DELETE FROM stock WHERE product_id LIKE 'e2e-%'; "
        "DELETE FROM products WHERE id LIKE 'e2e-%'; "
        "DELETE FROM brands WHERE id LIKE 'e2e-%' OR name LIKE 'E2E %'; "
        "DELETE FROM categories WHERE name LIKE 'E2E %'; "
        "DELETE FROM payment_modes WHERE name LIKE 'E2E %'; "
        "DELETE FROM warehouses WHERE name LIKE 'E2E %'; "
        "UPDATE meta SET v = v + 1 WHERE k IN ('seq', 'cat_seq'); "
        "INSERT INTO brands (id, name, ver) VALUES ('e2e-b1', 'E2E Brand', (SELECT v FROM meta WHERE k='seq')); "
        "INSERT INTO products (id, code, name, brand_id, category_ids, price_wholesale, price_reseller, price_regular, photos, specs, hidden, created_at, ver) VALUES "
        "('e2e-p1', 'E2E-1', 'Test Chrono', 'e2e-b1', json_array('cat-men'), 1000, 1500, 2000, '[]', json_array(json_object('label', 'Strap', 'value', 'Steel')), 0, 1700000000000, (SELECT v FROM meta WHERE k='seq')), "
        "('e2e-p2', 'E2E-2', 'Test Petite', 'e2e-b1', json_array('cat-women'), 3000, 3500, 4000, '[]', '[]', 0, 1700000000001, (SELECT v FROM meta WHERE k='seq')), "
        "('e2e-p3', 'E2E-3', 'Hidden One', 'e2e-b1', json_array('cat-men'), 1, 1, 1, '[]', '[]', 1, 1700000000002, (SELECT v FROM meta WHERE k='seq')); "
        "INSERT INTO stock (id, product_id, warehouse_id, qty, ver) VALUES "
        "('e2e-p1|wh1', 'e2e-p1', 'wh1', 5, (SELECT v FROM meta WHERE k='seq')), "
        "('e2e-p2|wh2', 'e2e-p2', 'wh2', 0, (SELECT v FROM meta WHERE k='seq'))"
    )


def people(p):
    setup()

    # ---------- Super Admin sync ----------
    sa, r = login(p, SUPER, INITIAL)
    ok(r.status == 200, f"Super Admin signs in ({r.status})")
    s1 = sync(sa)
    rows = (s1.json or {}).get("rows", {})
    ok(s1.status == 200 and isinstance(s1.json.get("seq"), int), "full sync answers with a seq")
    ok(len(rows.get("codes", [])) == 3, "full sync loads 3 access codes")
    ok("team" in rows, "full sync has the team table")
    ok(len(rows.get("warehouses", [])) >= 3, "full sync loads warehouses")
    ok(len(rows.get("categories", [])) >= 4, "full sync loads categories")
    ok(len(rows.get("paymentModes", [])) >= 4, "full sync loads payment modes")
    ok(len(rows.get("accounts", [])) >= 3, "full sync loads money accounts")
    ok(len(rows.get("moneyCategories", [])) >= 12, "full sync loads money categories")
    ok(any(x["id"] == "e2e-p1" for x in rows.get("products", [])), "full sync loads products")
    ok(all("passHash" not in x and "pass_hash" not in x for x in rows.get("team", [])), "team rows carry no password hash")
    ok(all("tokenHash" not in x and "token_hash" not in x for x in rows.get("sessions", [])), "session rows carry no token hash")
    ok(not s1.json.get("more"), "small database fits in one page")
    s2 = sync(sa, s1.json["seq"], s1.json.get("cursors"))
    ok(s2.json == {"same": True, "seq": s1.json["seq"]}, f"second sync with the same seq -> same:true ({s2.json})")
    ok(api(request_context(p), "GET", "/api/admin/sync", origin=None).status == 401, "sync without a cookie -> 401")

    # ---------- sync pages: at most 700 rows per answer across all tables ----------
    d1(
        "UPDATE meta SET v = v + 1 WHERE k = 'seq'; "
        "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 900) "
        "INSERT INTO stock_moves (id, at, product_id, warehouse_id, qty, reason, by_line, note, ver) "
        "SELECT printf('e2e-mv-%04d', i), 1700000000000 + i, 'e2e-p1', 'wh1', 1, 'added', 'E2E', '', (SELECT v FROM meta WHERE k='seq') FROM n"
    )
    pages, seen, cur, last = [], [], {}, None
    for _ in range(20):
        last = sync(sa, None, cur)
        if last.status != 200:
            break
        pages.append(sum(len(v) for v in last.json["rows"].values()))
        seen += [x["id"] for x in last.json["rows"].get("moves", []) if x["id"].startswith("e2e-mv-")]
        cur.update(last.json.get("cursors") or {})
        if not last.json.get("more"):
            break
    ok(len(pages) >= 2 and max(pages) <= 700, f"a full load of 900+ rows comes in pages of at most 700 rows ({pages})")
    ok(last is not None and last.status == 200 and not last.json.get("more"), "paging ends with more = false")
    ok(len(seen) == 900 and len(set(seen)) == 900, f"every row arrives exactly once across the pages ({len(seen)}, {len(set(seen))} unique)")
    d1("DELETE FROM stock_moves WHERE id LIKE 'e2e-mv-%'")

    # ---------- team logins ----------
    r = act(sa, "team.create", {"name": "E2E Staff", "login": STAFF_LOGIN, "role": "staff", "password": PW})
    ok(r.status == 200 and r.json.get("id"), f"team.create staff ({r.status} {r.json})")
    staff_id = (r.json or {}).get("id")
    r = act(sa, "team.create", {"name": "E2E Accounts", "login": ACC_LOGIN, "role": "accounts", "password": PW})
    ok(r.status == 200, f"team.create accounts ({r.status})")
    acc_id = (r.json or {}).get("id")
    r = act(sa, "team.create", {"name": "Dup", "login": STAFF_LOGIN, "role": "staff", "password": PW})
    ok(r.status == 409, f"team.create with a taken login -> 409 ({r.status})")
    r = act(sa, "team.create", {"name": "Short", "login": "e2e-short", "role": "staff", "password": "short"})
    ok(r.status == 400, f"team.create with a 5-character password -> 400 ({r.status})")
    r = act(sa, "team.create", {"name": "Short", "login": "e2e-short", "role": "staff", "password": "Elevenchars"})
    ok(r.status == 400, f"team.create with an 11-character password -> 400 ({r.status})")
    s3 = sync(sa, s1.json["seq"], s1.json.get("cursors"))
    team = {x["login"]: x for x in s3.json.get("rows", {}).get("team", [])}
    ok(STAFF_LOGIN in team and ACC_LOGIN in team, "incremental sync brings the new logins")

    st, r = login(p, STAFF_LOGIN, PW)
    ok(r.status == 200 and r.json.get("role") == "staff", f"new staff login signs in ({r.status})")
    ac, r = login(p, ACC_LOGIN, PW)
    ok(r.status == 200 and r.json.get("role") == "accounts", f"new accounts login signs in ({r.status})")

    # ---------- role limits ----------
    ss = sync(st)
    keys = set((ss.json or {}).get("rows", {}).keys())
    ok(ss.status == 200 and not keys & {"sales", "txns", "customers", "codes", "team", "sessions"}, f"staff sync has no sales/txns/customers/codes/team/sessions ({sorted(keys)})")
    ok({"products", "stock", "warehouses", "moves"} <= keys, "staff sync has products, stock, warehouses and moves")
    ok(act(st, "team.create", {"name": "X", "login": "e2e-x", "role": "staff", "password": PW}).status == 403, "staff calling team.create -> 403")
    ok(act(st, "customer.add", {"name": "X Y", "mobile": MOB_ADMIN, "type": "regular"}).status == 403, "staff calling customer.add -> 403")
    ok(act(ac, "warehouse.save", {"name": "E2E Nope", "place": ""}).status == 403, "accounts calling warehouse.save -> 403")
    ok(act(ac, "settings.save", {"phone": "9999999999", "whatsappUrl": "https://wa.me/1", "whatsappNumber": "9999999999"}).status == 403, "accounts calling settings.save -> 403")
    ok(act(sa, "no.such.action").status == 400, "unknown action -> 400")
    asy = sync(ac)
    akeys = set((asy.json or {}).get("rows", {}).keys())
    ok({"customers", "sales", "txns", "sessions", "paymentModes"} <= akeys and "codes" not in akeys and "team" not in akeys, f"accounts sync keys ({sorted(akeys)})")
    ok(all(x.get("kind") == "customer" for x in asy.json["rows"].get("sessions", [])), "accounts see only customer sessions")
    r = api(request_context(p), "POST", "/api/admin/action", {"type": "settings.save", "input": {}}, origin="https://evil.example")
    ok(r.status == 403, "action from another origin -> 403")

    # ---------- customers ----------
    regular = code_of("regular")
    c1 = request_context(p)
    enter(c1, regular, "Twice Customer", MOB_TWICE)
    enter(request_context(p), regular, "Twice Again", MOB_TWICE)
    row = d1(f"SELECT COUNT(*) AS n, MAX(visits) AS v FROM customers WHERE mobile='{MOB_TWICE}'")[0]
    ok(row["n"] == 1 and row["v"] == 2, f"customer entering twice with one mobile leaves one row with visits 2 ({row})")

    r = act(ac, "customer.add", {"name": "E2E Traders", "mobile": MOB_ADMIN, "type": "wholesale", "kind": "business", "businessName": "E2E Traders Pvt", "notes": ""})
    ok(r.status == 200 and r.json.get("id"), f"accounts can add a customer ({r.status} {r.json})")
    cust_id = (r.json or {}).get("id")
    r = act(sa, "customer.add", {"name": "Copy", "mobile": MOB_ADMIN, "type": "regular"})
    ok(r.status == 409 and r.json.get("existingId") == cust_id, f"same mobile again -> 409 with existingId ({r.status} {r.json})")
    r = act(ac, "customer.update", {"id": cust_id, "name": "E2E Traders", "mobile": MOB_ADMIN, "type": "reseller", "kind": "individual"})
    ok(r.status == 403, "accounts can't edit customers (Super Admin only)")
    r = act(sa, "customer.update", {"id": cust_id, "name": "E2E Traders 2", "mobile": MOB_ADMIN, "type": "reseller", "kind": "individual"})
    ok(r.status == 200 and d1(f"SELECT type FROM customers WHERE id='{cust_id}'")[0]["type"] == "reseller", "Super Admin edits a customer")
    twice_id = d1(f"SELECT id FROM customers WHERE mobile='{MOB_TWICE}'")[0]["id"]
    r = act(sa, "customer.update", {"id": cust_id, "name": "E2E Traders 2", "mobile": MOB_TWICE, "type": "reseller", "kind": "individual"})
    ok(r.status == 409 and r.json.get("existingId") == twice_id, "editing to another customer's mobile -> 409")
    r = act(sa, "customer.delete", {"id": cust_id})
    ok(r.status == 200 and not d1(f"SELECT id FROM customers WHERE id='{cust_id}'"), "customer without sales can be deleted")
    s4 = sync(sa, s3.json["seq"], s3.json.get("cursors"))
    tombs = s4.json.get("rows", {}).get("tombstones", [])
    ok(any(t["tbl"] == "customers" and t["rowId"] == cust_id for t in tombs), "the delete reaches sync as a tombstone")

    # Deleting a customer who is in the catalogue right now ends that visit.
    gone = request_context(p)
    r = enter(gone, regular, "Gone Customer", MOB_GONE)
    ok(r.status == 200, f"a customer enters ({r.status})")
    gone_id = d1(f"SELECT id FROM customers WHERE mobile='{MOB_GONE}'")[0]["id"]
    r = act(sa, "customer.delete", {"id": gone_id})
    ok(r.status == 200, f"Super Admin deletes the customer during the visit ({r.status})")
    live = d1(f"SELECT COUNT(*) AS n FROM sessions WHERE customer_id = '{gone_id}' AND ended_at IS NULL")[0]["n"]
    ok(live == 0, f"the customer's open visit is ended in the same change ({live} open)")
    r = api(gone, "POST", "/api/list", {"op": "add", "productId": "e2e-p1", "qty": None})
    ok(r.status == 401 and (r.json or {}).get("ended") == "admin", f"their next My list change -> 401 ended 'admin', not 500 ({r.status} {r.json})")

    # Successful entries are capped per IP (30 per 15 minutes), with or without the rate-limit binding.
    keys = d1("SELECT key FROM auth_failures WHERE key LIKE 'enter:%'")
    ok(len(keys) == 1, f"each entry is counted per IP ({keys})")
    if keys:
        ek = keys[0]["key"]
        d1(f"UPDATE auth_failures SET count = 29 WHERE key = '{ek}'")
        r = api(request_context(p), "POST", "/api/access/enter", {"code": regular, "name": "Gone Customer", "mobile": MOB_GONE})
        ok(r.status == 200, f"the 30th entry still opens the catalogue ({r.status})")
        r = api(request_context(p), "POST", "/api/access/enter", {"code": regular, "name": "Gone Customer", "mobile": MOB_GONE})
        ok(r.status == 429 and (r.json or {}).get("reason") == "locked", f"the 31st entry from the same IP waits ({r.status} {r.json})")
        d1(f"DELETE FROM auth_failures WHERE key = '{ek}'")

    # ---------- catalogue price tier ----------
    res = request_context(p)
    r = enter(res, code_of("reseller"), "Reseller Test", MOB_RES)
    ok(r.status == 200, f"reseller enters ({r.status})")
    res_session = (r.json or {}).get("sessionId")

    # An odd product: a deleted category between two others, quotes and a rupee sign, no photos, a blank detail.
    d1(
        "UPDATE meta SET v = v + 1 WHERE k = 'cat_seq'; "
        "INSERT INTO products (id, code, name, brand_id, category_ids, price_wholesale, price_reseller, price_regular, photos, specs, hidden, created_at, ver) VALUES "
        "('e2e-p4', 'E2E-4', 'Quote ' || char(34) || 'Q' || char(34) || ' ' || char(8377), 'e2e-b1', "
        "json_array('cat-premium-range', 'e2e-gone', 'cat-men'), 10, 20, 30, '[]', "
        "json_array(json_object('label', 'Dial', 'value', '  '), json_object('label', 'Strap', 'value', 'Steel')), 0, "
        f"{int(time.time() * 1000)}, 0)"
    )
    odd = api(res, "GET", "/api/catalogue", origin=None)
    odd_prods = {x["id"]: x for x in (odd.json or {}).get("catalogue", {}).get("products", [])}
    p4 = odd_prods.get("e2e-p4", {})
    name4 = 'Quote "Q" \u20b9'
    ok(p4.get("categories") == ["Premium Range", "Removed", "Men"] and p4.get("category") == "Premium Range",
       f"categories keep their order and a deleted one shows as Removed ({p4.get('categories')})")
    ok(p4.get("name") == name4 and p4.get("photos") == [{"src": "/brand/vk-dark.png", "alt": f"E2E Brand {name4}, photo 1"}],
       f"quotes and the rupee sign survive; without photos the fallback photo and its alt text ({p4.get('photos')})")
    ok(p4.get("specs") == [{"label": "Strap", "value": "Steel"}], f"a blank detail is left out ({p4.get('specs')})")
    ok(p4.get("soldOut") is True and p4.get("isNew") is True and odd_prods.get("e2e-p1", {}).get("isNew") is False,
       f"soldOut and isNew are true/false ({p4.get('soldOut')!r}, {p4.get('isNew')!r})")
    d1("DELETE FROM products WHERE id = 'e2e-p4'; UPDATE meta SET v = v + 1 WHERE k = 'cat_seq'")

    cat = api(res, "GET", "/api/catalogue", origin=None)
    prods = {x["id"]: x for x in (cat.json or {}).get("catalogue", {}).get("products", [])}
    ok(cat.status == 200 and "e2e-p1" in prods and prods["e2e-p1"]["price"] == 1500, f"reseller catalogue shows price_reseller ({prods.get('e2e-p1', {}).get('price')})")
    bad = [k for x in prods.values() for k in ("stock", "qty", "allPrices", "prices") if k in x]
    ok(not bad, f"catalogue products have no stock, qty or allPrices fields ({bad})")
    ok(prods.get("e2e-p2", {}).get("soldOut") is True and prods.get("e2e-p1", {}).get("soldOut") is False, "Sold out follows total stock 0")
    ok("e2e-p3" not in prods, "hidden products are not in the catalogue")
    ok(prods.get("e2e-p2", {}).get("price") == 3500, "every product shows the reseller price")
    cs = cat.json.get("cs")
    same = api(res, "GET", f"/api/catalogue?cs={cs}", origin=None)
    ok(same.json and same.json.get("same") is True and same.json.get("session", {}).get("expiresAt"), "catalogue poll with the same cs -> same:true with the session")
    pv = api(sa, "GET", "/api/catalogue", origin=None)
    pp = {x["id"]: x for x in (pv.json or {}).get("catalogue", {}).get("products", [])}
    ok(pv.status == 200 and pp.get("e2e-p1", {}).get("allPrices") == {"wholesale": 1000, "reseller": 1500, "regular": 2000}, "admin preview has allPrices")
    ok(api(request_context(p), "GET", "/api/catalogue", origin=None).status == 401, "catalogue without a cookie -> 401")
    # A repeat load is answered from what the Worker already built, until cat_seq moves.
    def names():
        r = api(res, "GET", "/api/catalogue", origin=None)
        return {x["id"]: x["name"] for x in (r.json or {}).get("catalogue", {}).get("products", [])}
    d1("UPDATE products SET name = 'Renamed In SQL' WHERE id = 'e2e-p1'")  # no cat_seq bump
    ok(names().get("e2e-p1") == "Test Chrono", "a repeat load with the same cat_seq does not read the products again")
    d1("UPDATE meta SET v = v + 1 WHERE k = 'cat_seq'")
    ok(names().get("e2e-p1") == "Renamed In SQL", "once cat_seq moves the next load shows the change")
    d1("UPDATE products SET name = 'Test Chrono' WHERE id = 'e2e-p1'; UPDATE meta SET v = v + 1 WHERE k = 'cat_seq'")

    # ---------- "My list" writes are capped per IP (200 changes, 10 whole-list replacements per 15 minutes) ----------
    d1("DELETE FROM auth_failures WHERE key LIKE 'list%'")
    add = {"op": "add", "productId": "e2e-p1", "qty": None}
    replace = {"op": "replace", "items": [{"productId": "e2e-p1", "qty": 2}]}
    r = api(res, "POST", "/api/list", {"op": "replace", "items": replace["items"] * 31})
    ok(r.status == 400, f"a 31-line list -> 400 ({r.status} {r.json})")
    for body, prefix, cap, label in ((add, "list:", 200, "change"), (replace, "list-replace:", 10, "replacement")):
        ok(api(res, "POST", "/api/list", body).status == 200, f"a list {label} is saved")
        keys = d1(f"SELECT key FROM auth_failures WHERE key LIKE '{prefix}%'")
        ok(len(keys) == 1, f"each list {label} is counted per IP ({keys})")
        if not keys:
            continue
        d1(f"UPDATE auth_failures SET count = {cap - 1} WHERE key = '{keys[0]['key']}'")
        r = api(res, "POST", "/api/list", body)
        ok(r.status == 200, f"{label} number {cap} is saved ({r.status})")
        r = api(res, "POST", "/api/list", body)
        ok(r.status == 429 and (r.json or {}).get("retryInSeconds", 0) > 600,
           f"{label} number {cap + 1} from the same IP waits ({r.status} {r.json})")
        if body is replace:
            ok(api(res, "POST", "/api/list", add).status == 200, "single changes still work while replacements wait")
        d1("DELETE FROM auth_failures WHERE key LIKE 'list%'")
    api(res, "POST", "/api/list", {"op": "clear"})
    d1("DELETE FROM auth_failures WHERE key LIKE 'list%'")
    # ---------- a full "My list" counts only the watches still shown ----------
    fill = [f"e2e-l{i:02d}" for i in range(31)]
    d1("INSERT INTO products (id, code, name, brand_id, price_wholesale, price_reseller, price_regular) VALUES "
       + ", ".join(f"('{pid}', '{pid}', 'List {pid}', 'e2e-b1', 1, 1, 1)" for pid in fill))

    def listed():
        return {i["productId"]: i["qty"] for i in (api(res, "GET", "/api/list", origin=None).json or {}).get("items", [])}

    def add_line(pid, qty=None):
        return api(res, "POST", "/api/list", {"op": "add", "productId": pid, "qty": qty}).status

    r = api(res, "POST", "/api/list", {"op": "replace", "items": [{"productId": pid, "qty": None} for pid in fill[:30]]})
    ok(r.status == 200 and len(listed()) == 30, f"a list of 30 watches is saved ({r.status})")
    add_line(fill[30])
    ok(len(listed()) == 30 and fill[30] not in listed(), "a 31st watch is not added")
    d1(f"UPDATE products SET hidden = 1 WHERE id = '{fill[0]}'")
    status, got = add_line(fill[30]), listed()
    ok(status == 200 and len(got) == 30 and fill[30] in got,
       f"with one listed watch hidden, a new one is saved and read back ({status}, {len(got)} lines)")
    add_line(fill[1], 7)
    ok(listed().get(fill[1]) == 7, f"at 30 shown lines, adding a listed watch again still updates its quantity ({listed().get(fill[1])})")
    api(res, "POST", "/api/list", {"op": "clear"})
    d1("DELETE FROM products WHERE id LIKE 'e2e-l%'; DELETE FROM auth_failures WHERE key LIKE 'list%'")

    # ---------- settings ----------
    old = api(request_context(p), "GET", "/api/public/settings", origin=None).json
    r = act(sa, "settings.save", {"phone": "9811100000", "whatsappUrl": old["whatsappUrl"], "whatsappNumber": old["whatsappNumber"]})
    ok(r.status == 200, f"settings.save ({r.status})")
    pub = api(request_context(p), "GET", "/api/public/settings", origin=None).json
    ok(pub.get("phone") == "9811100000", "phone change shows in /api/public/settings")
    cat2 = api(res, "GET", f"/api/catalogue?cs={cs}", origin=None)
    ok(cat2.json and not cat2.json.get("same") and cat2.json.get("settings", {}).get("phone") == "9811100000", "phone change shows in the catalogue response")
    ok(act(sa, "settings.save", {"phone": "12", "whatsappUrl": "https://x.com", "whatsappNumber": "1"}).status == 400, "bad contact details -> 400")
    act(sa, "settings.save", {"phone": old["phone"], "whatsappUrl": old["whatsappUrl"], "whatsappNumber": old["whatsappNumber"]})

    # ---------- sessions ----------
    before = d1(f"SELECT expires_at FROM sessions WHERE id='{res_session}'")[0]["expires_at"]
    r = act(sa, "sessions.extend", {"sessionId": res_session, "ms": 1_800_000})
    after = d1(f"SELECT expires_at FROM sessions WHERE id='{res_session}'")[0]["expires_at"]
    ok(r.status == 200 and after - before == 1_800_000 and r.json.get("expiresAt") == after, f"sessions.extend moves expiresAt by 30 min ({after - before})")
    cat3 = api(res, "GET", f"/api/catalogue?cs={cat2.json.get('cs')}", origin=None)
    ok(cat3.json.get("session", {}).get("expiresAt") == after, "the customer's catalogue poll gets the new end time")
    full = api(res, "GET", "/api/catalogue", origin=None)
    ok((full.json or {}).get("session", {}).get("expiresAt") == after and full.json["session"].get("name") == "Reseller Test",
       "a full load answered from memory carries this visit's own session")
    ok(act(sa, "sessions.extend", {"sessionId": res_session, "ms": 999}).status == 400, "extend by an amount not offered -> 400")
    r = act(sa, "sessions.end", {"sessionId": res_session})
    ok(r.status == 200, "sessions.end")
    cat4 = api(res, "GET", "/api/catalogue", origin=None)
    ok(cat4.status == 401 and cat4.json == {"ended": "admin"}, f"ended customer's /api/catalogue -> 401 ended 'admin' ({cat4.status} {cat4.json})")
    ok(act(sa, "sessions.extend", {"sessionId": res_session, "ms": 1_800_000}).status == 409, "extend an ended visit -> 409")
    r = act(sa, "sessions.endAllCustomers")
    ok(r.status == 200 and isinstance(r.json.get("count"), int), f"sessions.endAllCustomers -> count ({r.json})")
    ok(act(sa, "sessions.endMember", {"userId": "super"}).status == 400, "Super Admin can't end their own login from Who's online")

    # ---------- access codes ----------
    old_code = code_of("regular")
    new_code = f"E2E-{int(time.time()) % 1000000}"
    r = act(sa, "codes.save", {"type": "regular", "code": new_code.lower() + " ", "logoutType": True})
    ok(r.status == 200 and code_of("regular") == new_code, f"codes.save stores the cleaned code ({r.status})")
    chk = api(request_context(p), "POST", "/api/access/check", {"code": old_code})
    ok(chk.json == {"ok": False, "reason": "invalid"}, f"the old code stops working ({chk.json})")
    ok(api(request_context(p), "POST", "/api/access/check", {"code": new_code}).json == {"ok": True}, "the new code works")
    ok(act(sa, "codes.save", {"type": "wholesale", "code": new_code}).status == 409, "a code used by another type -> 409")
    ok(act(sa, "codes.save", {"type": "wholesale", "code": "AB"}).status == 400, "a too-short code -> 400")
    ok(act(sa, "codes.save", {"type": "wholesale", "code": "ABC-123"}).status == 400, "a 7-character code -> 400")
    d1("DELETE FROM auth_failures")

    # ---------- warehouses ----------
    r = act(st, "warehouse.save", {"name": "E2E Godown", "place": "Back lane"})
    ok(r.status == 200, f"staff adds a warehouse ({r.status})")
    wh = r.json.get("id")
    ok(act(st, "warehouse.save", {"name": "e2e godown", "place": ""}).status == 409, "warehouse names are unique (any case)")
    ok(act(st, "warehouse.save", {"id": wh, "name": "E2E Godown 2", "place": "x"}).status == 200, "staff renames a warehouse")
    r = act(st, "warehouse.delete", {"id": "wh1"})
    ok(r.status == 409 and "units" in r.json.get("error", ""), f"warehouse.delete with stock -> 409 ({r.json})")
    ok(act(st, "warehouse.delete", {"id": wh}).status == 200 and not d1(f"SELECT id FROM warehouses WHERE id='{wh}'"), "an empty warehouse can be deleted")

    # ---------- categories and brands ----------
    r = act(st, "category.add", {"name": "E2E Couple"})
    ok(r.status == 200, "staff adds a category")
    cat_id = r.json.get("id")
    ok(act(st, "category.add", {"name": "e2e couple"}).status == 409, "category names are unique (any case)")
    ok(act(st, "category.add", {"name": "E" * 31}).status == 400, "category names have at most 30 characters")
    ok(act(st, "category.rename", {"id": cat_id, "name": "E2E Pairs"}).status == 200, "rename a category")
    ok(act(st, "category.delete", {"id": "cat-men"}).status == 409, "a category used by products can't be deleted")
    ok(act(st, "category.delete", {"id": cat_id}).status == 200, "an unused category can be deleted")
    ok(act(st, "brand.delete", {"id": "e2e-b1"}).status == 409, "a brand used by products can't be deleted")
    r = act(st, "brand.add", {"name": "E2E Spare"})
    ok(r.status == 200 and act(st, "brand.delete", {"id": r.json.get("id")}).status == 200, "add and delete an unused brand")
    ok(act(ac, "category.add", {"name": "E2E Nope"}).status == 403, "accounts can't add categories")

    # ---------- payment modes ----------
    r = act(ac, "paymentMode.add", {"name": "E2E Cheque", "accountId": "acc-bank"})
    ok(r.status == 200, f"accounts adds a payment mode ({r.status})")
    pm = r.json.get("id")
    ok(act(ac, "paymentMode.add", {"name": "e2e cheque", "accountId": "acc-bank"}).status == 409, "payment mode names are unique")
    ok(act(ac, "paymentMode.add", {"name": "E2E Bad", "accountId": "acc-nope"}).status == 400, "payment mode needs an existing account")
    r = act(ac, "paymentMode.update", {"id": pm, "active": False, "accountId": None})
    row = d1(f"SELECT active, account_id FROM payment_modes WHERE id='{pm}'")[0]
    ok(r.status == 200 and row["active"] == 0 and row["account_id"] is None, "turn a mode off and clear its account")
    ok(act(ac, "paymentMode.delete", {"id": pm}).status == 200, "an unused payment mode can be deleted")
    ok(act(st, "paymentMode.add", {"name": "E2E Staff", "accountId": "acc-bank"}).status == 403, "staff can't add payment modes")

    # ---------- team: password, turn off, delete ----------
    ok(act(sa, "team.password", {"id": staff_id, "password": "E2e-Password-2", "logout": True}).status == 200, "team.password")
    ok(api(st, "GET", "/api/auth/me", origin=None).status == 401, "'log them out' ended the staff session")
    st2, r = login(p, STAFF_LOGIN, "E2e-Password-2")
    ok(r.status == 200, "staff signs in with the new password")

    # A reset also lifts the member's sign-in locks: this IP, other IPs, the cross-IP cap, password change.
    d1("DELETE FROM auth_failures")
    wrong = request_context(p)
    for i in range(5):
        api(wrong, "POST", "/api/auth/login", {"login": STAFF_LOGIN, "password": f"wrong-{i}"})
    r = api(wrong, "POST", "/api/auth/login", {"login": STAFF_LOGIN, "password": "E2e-Password-2"})
    ok(r.status == 429 and (r.json or {}).get("retryInSeconds", 0) > 60, f"5 wrong passwords lock the staff login ({r.status} {r.json})")
    locked = "0, 0, 99999999999999"
    d1("INSERT OR REPLACE INTO auth_failures (key, count, first_at, locked_until) VALUES "
       f"('login:{STAFF_LOGIN}', {locked}), ('login-all:{STAFF_LOGIN}', {locked}), "
       f"('login:{STAFF_LOGIN}|203.0.113.9', {locked}), ('login:{STAFF_LOGIN}.au|203.0.113.9', {locked})")
    ok(act(sa, "team.password", {"id": staff_id, "password": "E2e-Password-3"}).status == 200, "Super Admin resets the locked password")
    keys = [x["key"] for x in d1(f"SELECT key FROM auth_failures WHERE key LIKE 'login%:{STAFF_LOGIN}%'")]
    ok(keys == [f"login:{STAFF_LOGIN}.au|203.0.113.9"], f"the reset removes this login's locks and no other login's ({keys})")
    _, r = login(p, STAFF_LOGIN, "E2e-Password-3")
    ok(r.status == 200, f"right after the reset the new password signs in ({r.status})")
    d1("DELETE FROM auth_failures")
    r = act(sa, "team.update", {"id": staff_id, "name": "E2E Staff", "login": STAFF_LOGIN, "role": "staff", "active": False})
    ok(r.status == 200 and api(st2, "GET", "/api/auth/me", origin=None).status == 401, "turning a login off ends its session")
    ok(act(sa, "team.update", {"id": "super", "name": "X Y", "login": SUPER, "role": "staff", "active": True}).status == 404, "the Super Admin row can't be edited as a team login")
    ok(act(sa, "sessions.endMember", {"userId": acc_id}).status == 200 and api(ac, "GET", "/api/auth/me", origin=None).status == 401, "sessions.endMember logs the accounts login out")
    ok(act(sa, "team.delete", {"id": staff_id}).status == 200 and not d1(f"SELECT id FROM users WHERE id='{staff_id}'"), "team.delete")

    audit = {x["action"] for x in d1("SELECT DISTINCT action FROM audit_log")}
    ok({"team.create", "customer.add", "settings.save", "codes.save", "sessions.extend", "warehouse.save"} <= audit, "actions write audit rows")

    # ---------- My list saved per mobile number ----------
    my_list(p, new_code)

    # ---------- admin pages in the browser ----------
    admin_pages(p)


def card_add(page, name):
    page.get_by_role("button", name=f"Add {name} to my list").first.click()


def gate_enter(page, code, name=None, mobile=None):
    page.goto(BASE + "/", wait_until="load")
    page.wait_for_selector("#code", timeout=20000)
    page.fill("#code", code)
    page.click("button[type=submit]")
    page.wait_for_selector("#name", timeout=15000)
    prefilled = (page.input_value("#name"), page.input_value("#mobile"))
    if name is not None:
        page.fill("#name", name)
    if mobile is not None:
        page.fill("#mobile", mobile)
    page.click("button[type=submit]")
    page.wait_for_url("**/catalogue**", timeout=20000)
    page.get_by_text("Test Chrono").first.wait_for(timeout=20000)
    return prefilled


def list_api(page):
    return api(page.context.request, "GET", "/api/list", origin=None)


def wait_list(page, n, qty=None, tries=20):
    for _ in range(tries):
        r = list_api(page)
        items = (r.json or {}).get("items", [])
        if len(items) == n and (qty is None or any(i.get("qty") == qty for i in items)):
            return items
        time.sleep(0.5)
    return (list_api(page).json or {}).get("items", [])


def my_list(p, code):
    br = browser(p)
    init = "localStorage.setItem('vk.catalogue.help.seen', '1')"
    errors = []

    ctx1 = context(br, viewport={"width": 1440, "height": 900})
    ctx1.add_init_script(init)
    pg = ctx1.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    gate_enter(pg, code, "List Person", MOB_A)
    card_add(pg, "Test Chrono")
    card_add(pg, "Test Petite")
    items = wait_list(pg, 2)
    ok(len(items) == 2, f"two watches added in the catalogue are saved on the server ({items})")
    # Quantity for one of them (same calls the list drawer's stepper makes).
    r = api(pg.context.request, "POST", "/api/list", {"op": "qty", "productId": "e2e-p1", "qty": 3})
    ok(r.status == 200, "set a quantity")
    items = wait_list(pg, 2, qty=3)
    ok(any(i["productId"] == "e2e-p1" and i["qty"] == 3 for i in items), "the quantity is saved")
    ok(api(pg.context.request, "POST", "/api/list", {"op": "qty", "productId": "e2e-p1", "qty": 5000}).status == 400, "quantity above 999 -> 400")
    api(pg.context.request, "POST", "/api/list", {"op": "add", "productId": "e2e-nope", "qty": None})
    api(pg.context.request, "POST", "/api/list", {"op": "add", "productId": "e2e-p3", "qty": None})
    ok(len(wait_list(pg, 2)) == 2, "unknown and hidden products are not added")
    pg.get_by_role("button", name="Log out").first.click()
    pg.wait_for_url(BASE + "/", timeout=15000)
    ok(list_api(pg).status == 401, "after log out the list API answers 401")

    # Same browser: name and mobile are filled in, the list comes back.
    prefilled = gate_enter(pg, code)
    ok(prefilled == ("List Person", MOB_A), f"same device: name and mobile are prefilled ({prefilled})")
    ok(len(wait_list(pg, 2)) == 2, "same device: the list comes back")
    # What the browser itself sends to /api/list.
    posts = []
    pg.on("request", lambda r: r.method == "POST" and r.url.endswith("/api/list") and posts.append(r.post_data))

    def reload_catalogue():
        pg.reload(wait_until="load")
        pg.get_by_text("Test Chrono").first.wait_for(timeout=20000)
        time.sleep(3)

    d1("UPDATE products SET hidden = 1 WHERE id = 'e2e-p2'; UPDATE meta SET v = v + 1 WHERE k = 'cat_seq'")
    reload_catalogue()
    ok(not posts, f"a hidden watch left in this browser's copy doesn't make a reload send the list again ({posts})")
    d1("UPDATE products SET hidden = 0 WHERE id = 'e2e-p2'; UPDATE meta SET v = v + 1 WHERE k = 'cat_seq'")
    reload_catalogue()
    pg.route("**/api/list", lambda route: route.fulfill(status=429, content_type="application/json", body='{"error":"Too many changes.","retryInSeconds":600}')
             if route.request.method == "POST" else route.continue_())
    posts.clear()
    pg.get_by_role("button", name="Remove Test Petite from my list").first.click()
    card_add(pg, "Test Petite")
    time.sleep(12)  # past the 10 s retry used for other failures
    ok(len(posts) == 1, f"after a 429 the browser sends nothing until the server's wait is over ({len(posts)} requests)")
    pg.unroute("**/api/list")
    posts.clear()
    reload_catalogue()
    ok(len(posts) == 1 and '"replace"' in posts[0], f"a change the server never confirmed is sent again after a reload ({posts})")
    ok(len(wait_list(pg, 2, qty=3)) == 2, "and the list on the server is complete")
    # A removal and a new quantity the server never confirmed still hold after a reload.
    pg.route("**/api/list", lambda route: route.fulfill(status=429, content_type="application/json", body='{"error":"Too many changes.","retryInSeconds":600}')
             if route.request.method == "POST" else route.continue_())
    pg.get_by_role("button", name="Remove Test Petite from my list").first.click()
    pg.locator("header button", has_text="My list").click()
    pg.locator("dialog[aria-label='My list']").get_by_role("button", name="One more").click()
    time.sleep(1)
    pg.unroute("**/api/list")
    reload_catalogue()
    items = wait_list(pg, 1, qty=4)
    ok([(i["productId"], i["qty"]) for i in items] == [("e2e-p1", 4)], f"after a reload the server gets the removal and the new quantity ({items})")
    ok(pg.get_by_role("button", name="Add Test Petite to my list").count() >= 1, "and the removed watch stays removed on the page")
    card_add(pg, "Test Petite")
    api(pg.context.request, "POST", "/api/list", {"op": "qty", "productId": "e2e-p1", "qty": 3})
    ok(len(wait_list(pg, 2, qty=3)) == 2, "the watch can be added again")

    # New browser, same mobile: list and quantity restored, nothing prefilled.
    ctx2 = context(br, viewport={"width": 390, "height": 844})
    ctx2.add_init_script(init)
    pg2 = ctx2.new_page()
    pg2.on("pageerror", lambda e: errors.append(str(e)))
    prefilled2 = gate_enter(pg2, code, "List Person", MOB_A)
    ok(prefilled2 == ("", ""), f"another browser: nothing is prefilled ({prefilled2})")
    items2 = (list_api(pg2).json or {}).get("items", [])
    ok(len(items2) == 2 and any(i["productId"] == "e2e-p1" and i["qty"] == 3 for i in items2), f"another browser, same mobile: list and quantity restored ({items2})")
    pg2.wait_for_function("() => Object.keys(localStorage).some(k => k.startsWith('vk.list.') && JSON.parse(localStorage.getItem(k)).length === 2)", timeout=15000)
    ok(pg2.get_by_role("button", name="Remove Test Chrono from my list").count() >= 1, "the restored watches show as in the list")

    # Another mobile: empty list.
    ctx3 = context(br, viewport={"width": 1024, "height": 800})
    ctx3.add_init_script(init)
    pg3 = ctx3.new_page()
    gate_enter(pg3, code, "Other Person", MOB_B)
    time.sleep(1)
    ok((list_api(pg3).json or {}).get("items") == [], "a different mobile starts with an empty list")
    ok(api(request_context(p), "GET", "/api/list", origin=None).status == 401, "list API without a customer cookie -> 401")
    ok(not errors, f"no page errors in the catalogue {errors[:2]}")
    br.close()


def admin_pages(p):
    br = browser(p)
    bc = context(br, viewport={"width": 1440, "height": 900})
    bc.add_init_script("for (const r of ['super','staff','accounts']) localStorage.setItem('vk.guide.seen.' + r, '1')")
    pg = bc.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    # The sign-in page asks /api/auth/me first; its 401 is expected.
    pg.on("console", lambda m: m.type == "error" and "401" not in m.text and errors.append(m.text))
    d1("DELETE FROM auth_failures")
    pg.goto(BASE + "/vk-admin", wait_until="load")
    pg.wait_for_selector("#admin-id", timeout=20000)
    pg.fill("#admin-id", SUPER)
    pg.fill("#admin-pw", INITIAL)
    pg.click("button[type=submit]")
    pg.wait_for_url("**/vk-admin/home", timeout=20000)
    checks = {
        "codes": "Wholesalers",
        "team": "E2E Accounts",
        "online": "Who's online",
        "settings": "Contact on the website",
        "warehouses": "Warehouse 1",
        "categories": "E2E Brand",
        "payment-modes": "Bank transfer",
        "customers": "Twice Customer",
    }
    for slug, text in checks.items():
        pg.goto(f"{BASE}/vk-admin/{slug}", wait_until="load")
        try:
            pg.get_by_text(text).first.wait_for(timeout=15000)
            ok(True, f"/vk-admin/{slug} shows data from D1 ({text})")
        except Exception:
            ok(False, f"/vk-admin/{slug} shows data from D1 ({text})")
        pg.screenshot(path=f"{__import__('os').environ.get('TEMP', '.')}/vk-{slug}.png")

    # A real write through the UI: add a category, see it after the sync.
    pg.goto(BASE + "/vk-admin/categories", wait_until="load")
    pg.get_by_label("New categories").fill("E2E From UI")
    pg.get_by_label("New categories").press("Enter")
    try:
        pg.get_by_text("E2E From UI").first.wait_for(timeout=15000)
        ok(True, "adding a category in the panel saves it and shows it")
    except Exception:
        ok(False, "adding a category in the panel saves it and shows it")
    ok(bool(d1("SELECT id FROM categories WHERE name = 'E2E From UI'")), "the category is in D1")
    d1("DELETE FROM categories WHERE name = 'E2E From UI'")
    ok(not errors, f"no page or console errors in the panel {errors[:3]}")
    br.close()


# ======================================================================
# --part products (stage 4): photo upload to the media D1, products, stock
# ======================================================================

P_STAFF = "e2e-prod-staff"
P_ACC = "e2e.prod.accounts"
MOB_PROD = "9123400006"
TINY_WEBP = "UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=="  # 1x1 lossless WebP, used when Pillow is missing


def make_image(fmt, color=(23, 92, 160), size=64):
    try:
        from PIL import Image

        buf = io.BytesIO()
        Image.new("RGB", (size, size), color).save(buf, fmt)
        return buf.getvalue()
    except ImportError:
        if fmt != "WEBP":
            return None
        return base64.b64decode(TINY_WEBP)


def upload(ctx, data, ctype="image/webp", origin="same"):
    headers = {"content-type": ctype}
    if origin == "same":
        headers["origin"] = BASE
    elif origin:
        headers["origin"] = origin
    return Res(ctx.fetch(BASE + "/api/admin/media", method="POST", headers=headers, data=data))


def media_get(ctx, path, etag=None):
    headers = {"if-none-match": etag} if etag else {}
    r = ctx.fetch(BASE + path, method="GET", headers=headers)
    return r.status, {h["name"].lower(): h["value"] for h in r.headers_array}, (r.body() if r.status == 200 else b"")


def counts(pid):
    return {r["warehouse_id"]: r["qty"] for r in d1(f"SELECT warehouse_id, qty FROM stock WHERE product_id='{pid}'")}


def move_rows(pid):
    return d1(f"SELECT qty, reason, warehouse_id, by_line, note FROM stock_moves WHERE product_id='{pid}' ORDER BY at, rowid")


def photo_cleanup(st, anon, webp, pid_hash, brand):
    """Re-uploading renews a photo's date, and the daily clean-up gets past any number of used photos."""
    def row():
        return d1(f"SELECT created_at, hex(bytes) AS hex, mime, size FROM photos WHERE id = '{pid_hash}'", db="vk-watches-media")[0]

    before = row()
    d1(f"UPDATE photos SET created_at = 1 WHERE id = '{pid_hash}'", db="vk-watches-media")
    r = upload(st, webp)
    after = row()
    ok(r.status == 200 and after["created_at"] >= before["created_at"], f"uploading an existing photo again renews its date ({after['created_at']})")
    ok((after["hex"], after["mime"], after["size"]) == (before["hex"], before["mime"], before["size"]), "its bytes, type and size are unchanged")

    # 200 old photos used by 25 products (8 each), then one unused photo that is newer than them.
    d1(
        "WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 199) "
        "INSERT INTO photos (id, mime, bytes, size, created_at) SELECT printf('e2eclean%056d', i), 'image/webp', X'00', 1, 1 FROM n; "
        "INSERT INTO photos (id, mime, bytes, size, created_at) VALUES ('e2eunused', 'image/webp', X'00', 1, 2)",
        db="vk-watches-media",
    )
    d1(
        "WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 199) "
        "INSERT INTO products (id, code, name, brand_id, category_ids, price_wholesale, price_reseller, price_regular, photos, created_at) "
        "SELECT printf('e2e-clean-%02d', i / 8), printf('E2EP-CL%02d', i / 8), 'Clean-up', "
        f"'{brand}', json_array('cat-men'), 1, 1, 1, json_group_array(printf('/api/media/e2eclean%056d', i)), 0 FROM n GROUP BY i / 8"
    )
    at = int(time.time() // 86400 * 86400 + 20 * 3600 + 60) * 1000
    cron = anon.fetch(BASE + f"/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*&time={at}")
    ok(cron.status == 200, f"the daily clean-up run ({cron.status})")

    def left(where):
        return d1(f"SELECT COUNT(*) AS n FROM photos WHERE {where}", db="vk-watches-media")[0]["n"]

    for _ in range(5):
        if not left("id = 'e2eunused'"):
            break
        time.sleep(1)
    ok(left("id = 'e2eunused'") == 0, "the unused photo after 200 used ones is deleted")
    ok(left("id LIKE 'e2eclean%'") == 200 and left(f"id = '{pid_hash}'") == 1, "used and recently uploaded photos stay")
    d1("DELETE FROM products WHERE id LIKE 'e2e-clean-%'")
    d1("DELETE FROM photos WHERE id LIKE 'e2eclean%'", db="vk-watches-media")


def products_setup():
    ids = "(SELECT id FROM products WHERE code LIKE 'E2EP-%')"
    d1(
        "DELETE FROM auth_failures; "
        "UPDATE users SET pass_hash = NULL WHERE id = 'super'; "
        "DELETE FROM users WHERE login LIKE 'e2e%'; "
        f"DELETE FROM customer_lists WHERE product_id IN {ids}; "
        f"DELETE FROM stock_moves WHERE product_id IN {ids}; "
        f"DELETE FROM stock WHERE product_id IN {ids}; "
        "DELETE FROM products WHERE code LIKE 'E2EP-%'; "
        "DELETE FROM brands WHERE name = 'E2E Maker'; "
        f"DELETE FROM customers WHERE mobile = '{MOB_PROD}'; "
        "UPDATE meta SET v = v + 1 WHERE k IN ('seq', 'cat_seq')"
    )


def products(p):
    products_setup()
    sa, r = login(p, SUPER, INITIAL)
    ok(r.status == 200, f"Super Admin signs in ({r.status})")
    act(sa, "team.create", {"name": "E2E Prod Staff", "login": P_STAFF, "role": "staff", "password": PW})
    act(sa, "team.create", {"name": "E2E Prod Accounts", "login": P_ACC, "role": "accounts", "password": PW})
    st, r = login(p, P_STAFF, PW)
    ok(r.status == 200, f"staff signs in ({r.status})")
    ac, r = login(p, P_ACC, PW)
    ok(r.status == 200, f"accounts signs in ({r.status})")

    # ---------- photo upload ----------
    webp = make_image("WEBP")
    pid_hash = hashlib.sha256(webp).hexdigest()
    d1(f"DELETE FROM photos WHERE id = '{pid_hash}'", db="vk-watches-media")
    u1 = upload(st, webp)
    u2 = upload(st, webp)
    ok(u1.status == 200 and u1.json.get("id") == pid_hash and u1.json.get("url") == f"/api/media/{pid_hash}", f"staff uploads a WebP, id = SHA-256 ({u1.status} {u1.json})")
    ok(u2.status == 200 and u2.json.get("id") == u1.json.get("id"), "the same WebP again returns the same id")
    rows = d1(f"SELECT COUNT(*) AS n, MAX(mime) AS mime, MAX(size) AS size FROM photos WHERE id = '{pid_hash}'", db="vk-watches-media")[0]
    ok(rows["n"] == 1 and rows["mime"] == "image/webp" and rows["size"] == len(webp), f"MEDIA has exactly one row for it ({rows})")
    r = upload(st, b"hello, this is plain text and not a photo at all")
    ok(r.status == 400 and "isn't a photo" in (r.json or {}).get("error", ""), f"plain text bytes -> 400 ({r.status} {r.json})")
    ok(upload(st, b"hello", ctype="text/plain").status == 400, "a text/plain upload -> 400")
    big = b"RIFF\x00\x00\x00\x00WEBP" + b"\x00" * 1_600_000
    r = upload(st, big)
    ok(r.status == 413 and (r.json or {}).get("error") == "Photo is too big", f"1.6 MB body -> 413 ({r.status} {r.json})")
    ok(upload(ac, webp).status == 403, "accounts upload -> 403")
    ok(upload(request_context(p), webp).status == 401, "upload without a cookie -> 401")
    ok(upload(st, webp, origin="https://evil.example").status == 403, "upload from another origin -> 403")
    jpeg = make_image("JPEG", color=(200, 40, 40))
    if jpeg:
        r = upload(sa, jpeg, ctype="image/jpeg")
        ok(r.status == 200 and d1(f"SELECT mime FROM photos WHERE id = '{r.json.get('id')}'", db="vk-watches-media")[0]["mime"] == "image/jpeg", "Super Admin uploads a JPEG")

    anon = request_context(p)
    status, headers, body = media_get(anon, f"/api/media/{pid_hash}")
    ok(status == 200 and headers.get("content-type") == "image/webp" and body == webp, f"GET /api/media/<id> serves the WebP without a session ({status} {headers.get('content-type')})")
    ok(headers.get("cache-control") == "public, max-age=31536000, immutable" and headers.get("etag") == f'"{pid_hash}"', f"photo is cached for a year with an ETag ({headers.get('cache-control')})")
    status, headers, _ = media_get(anon, f"/api/media/{pid_hash}", etag=f'"{pid_hash}"')
    ok(status == 304 and "immutable" in headers.get("cache-control", ""), f"matching If-None-Match -> 304 ({status})")
    ok(media_get(anon, "/api/media/" + "0" * 64)[0] == 404, "unknown photo id -> 404")
    ok(media_get(anon, "/api/media/not-a-hash")[0] == 404, "malformed photo path -> 404")
    # Over 900 KB the photo is read as a BLOB instead of hex text; both give back the same bytes.
    large = b"RIFF\x00\x00\x00\x00WEBP" + os.urandom(1_000_000)
    r = upload(st, large)
    ok(r.status == 200, f"a 1 MB WebP body is accepted ({r.status})")
    if r.status == 200:
        status, headers, body = media_get(anon, r.json["url"])
        ok(status == 200 and body == large, f"GET serves the 1 MB photo byte for byte ({status}, {len(body or b'')} bytes)")
        d1(f"DELETE FROM photos WHERE id = '{r.json['id']}'", db="vk-watches-media")
    photo = f"/api/media/{pid_hash}"

    # ---------- products ----------
    r = act(st, "brand.add", {"name": "E2E Maker"})
    ok(r.status == 200, "staff adds a brand")
    brand = r.json.get("id")

    photo_cleanup(st, anon, webp, pid_hash, brand)

    before_no = d1("SELECT v FROM meta WHERE k = 'product_no'")[0]["v"]
    base = {
        "name": "E2E Navigator",
        "code": "e2ep-1",
        "brandId": brand,
        "categoryIds": ["cat-men", "cat-premium-range"],
        "prices": {"wholesale": 9000, "reseller": 9600, "regular": 11500},
        "photos": [photo],
        "specs": [{"label": "Strap", "value": "Steel"}],
        "hidden": False,
        "openingStock": {"wh1": 0, "wh2": 0, "wh3": 0},
    }
    r = act(st, "product.save", base)
    ok(r.status == 200 and r.json.get("id") and r.json.get("code") == "E2EP-1", f"product.save with 3 prices and the photo ({r.status} {r.json})")
    pid = (r.json or {}).get("id")
    row = (d1(f"SELECT * FROM products WHERE id = '{pid}'") or [{}])[0]
    ok(row.get("price_wholesale") == 9000 and row.get("price_reseller") == 9600 and row.get("price_regular") == 11500, "the 3 prices are stored")
    ok(json.loads(row.get("photos", "[]")) == [photo] and row.get("code") == "E2EP-1", "photo URL stored and code upper-cased")
    ok(d1("SELECT v FROM meta WHERE k = 'product_no'")[0]["v"] == before_no + 1, "product_no counter goes up by 1")
    ok(counts(pid) == {} and move_rows(pid) == [], "zero opening stock writes no stock rows or moves")
    r = act(st, "product.save", {**base, "code": "E2EP-1 ".lower(), "name": "Copy"})
    ok(r.status == 409 and r.json.get("error") == "Another product has this code.", f"a duplicate code (any case) -> 409 ({r.status} {r.json})")
    ok(act(st, "product.save", {**base, "code": "E2EP-X", "photos": ["/api/media/" + "1" * 64]}).status == 400, "a photo that was never uploaded -> 400")
    ok(act(st, "product.save", {**base, "code": "E2EP-X", "photos": []}).status == 400, "no photos -> 400")
    ok(act(st, "product.save", {**base, "code": "E2EP-X", "photos": ["https://evil.example/x.webp"]}).status == 400, "an outside photo URL -> 400")
    ok(act(st, "product.save", {**base, "code": "E2EP-X", "prices": {"wholesale": 0, "reseller": 1, "regular": 1}}).status == 400, "a price of 0 -> 400")
    ok(act(st, "product.save", {**base, "code": "E2EP-X", "brandId": "no-such-brand"}).status == 400, "an unknown brand -> 400")
    ok(act(st, "product.save", {**base, "code": "E2EP-X", "categoryIds": ["no-such-cat"]}).status == 400, "an unknown category -> 400")
    ok(act(st, "product.save", {**base, "code": "E2EP-X", "specs": [{"label": "x", "value": "y"}] * 11}).status == 400, "more than 10 details -> 400")
    ok(act(ac, "product.save", {**base, "code": "E2EP-X"}).status == 403, "accounts calling product.save -> 403")
    ok(not d1("SELECT id FROM products WHERE code = 'E2EP-X'"), "no rejected product was written")
    r = act(st, "product.save", {**base, "id": pid, "name": "E2E Navigator II", "code": "E2EP-1"})
    ok(r.status == 200 and d1(f"SELECT name FROM products WHERE id = '{pid}'")[0]["name"] == "E2E Navigator II", "editing a product saves the new name")

    # Customer with the reseller code sees the product (no stock yet -> Sold out).
    cust = request_context(p)
    r = enter(cust, code_of("reseller"), "Prod Reseller", MOB_PROD)
    ok(r.status == 200, f"reseller enters ({r.status})")

    def cat_product():
        c = api(cust, "GET", "/api/catalogue", origin=None)
        return {x["id"]: x for x in (c.json or {}).get("catalogue", {}).get("products", [])}.get(pid)

    cp = cat_product()
    ok(cp and cp.get("price") == 9600 and cp.get("soldOut") is True and cp.get("photos", [{}])[0].get("src") == photo, f"reseller catalogue: reseller price, Sold out, the uploaded photo ({cp})")

    # ---------- stock ----------
    def stock(input_, who=None):
        return act(who or st, "stock.apply", {"productId": pid, **input_})

    r = stock({"action": "add", "warehouseId": "wh1", "qty": 5, "note": ""})
    ok(r.status == 200 and counts(pid) == {"wh1": 5} and len(move_rows(pid)) == 1, f"staff: add 5 in wh1 -> wh1 5, one move ({r.status} {counts(pid)})")
    cp = cat_product()
    ok(cp and cp.get("soldOut") is False and not any(k in cp for k in ("stock", "qty", "allPrices", "prices")), "with stock the catalogue shows it as available, with no counts")
    r = stock({"action": "add", "warehouseId": "wh1", "qty": 1})
    ok(r.status == 200 and counts(pid) == {"wh1": 6}, "adding to an existing stock row adds up")
    stock({"action": "set", "counts": {"wh1": 5, "wh2": 0, "wh3": 0}})
    ok(counts(pid).get("wh1") == 5 and len(move_rows(pid)) == 3, "back to 5 with a count correction")
    n0 = len(move_rows(pid))
    r = stock({"action": "move", "warehouseId": "wh1", "toWarehouseId": "wh2", "qty": 2})
    m = move_rows(pid)[n0:]
    ok(r.status == 200 and counts(pid) == {"wh1": 3, "wh2": 2}, f"move 2 from wh1 to wh2 ({counts(pid)})")
    ok(sorted((x["reason"], x["warehouse_id"], x["qty"]) for x in m) == [("moved-in", "wh2", 2), ("moved-out", "wh1", -2)], f"move writes one row per warehouse ({m})")
    ok(stock({"action": "move", "warehouseId": "wh1", "toWarehouseId": "wh1", "qty": 1}).status == 400, "moving to the same warehouse -> 400")
    ok(stock({"action": "remove", "warehouseId": "wh2", "qty": 1}).status == 400, "remove without a reason -> 400")
    n1 = len(move_rows(pid))
    r = stock({"action": "remove", "warehouseId": "wh2", "qty": 1, "reason": "Damaged", "note": "Glass cracked"})
    m = move_rows(pid)[n1:]
    ok(r.status == 200 and counts(pid) == {"wh1": 3, "wh2": 1}, f"remove 1 from wh2 with a reason ({counts(pid)})")
    ok(len(m) == 1 and m[0]["reason"] == "removed" and m[0]["qty"] == -1 and m[0]["note"] == "Damaged · Glass cracked" and m[0]["by_line"], f"one 'removed' move with reason, note and by line ({m})")
    n2 = len(move_rows(pid))
    r = stock({"action": "remove", "warehouseId": "wh2", "qty": 5, "reason": "Lost or missing"})
    ok(r.status == 409 and r.json.get("error") == "Only 1 in Warehouse 2.", f"removing more than held -> 409 ({r.status} {r.json})")
    r = stock({"action": "move", "warehouseId": "wh1", "toWarehouseId": "wh3", "qty": 4})
    ok(r.status == 409, "moving more than held -> 409")
    ok(counts(pid) == {"wh1": 3, "wh2": 1} and len(move_rows(pid)) == n2, "counts and moves unchanged after the refused changes")
    # stock_nonneg is the last guard: make the database lower than the panel thinks, then remove.
    d1(f"UPDATE stock SET qty = 0 WHERE product_id = '{pid}' AND warehouse_id = 'wh2'")
    ok(stock({"action": "remove", "warehouseId": "wh2", "qty": 1, "reason": "Other"}).status == 409, "remove when the row is already 0 -> 409")
    d1(f"UPDATE stock SET qty = 1 WHERE product_id = '{pid}' AND warehouse_id = 'wh2'")
    r = stock({"action": "set", "counts": {"wh1": 0, "wh2": 1, "wh3": 0}})
    m = move_rows(pid)[n2:]
    ok(r.status == 200 and counts(pid) == {"wh1": 0, "wh2": 1} and len(m) == 1 and m[0]["reason"] == "adjusted" and m[0]["qty"] == -3, f"set wh1 to 0 -> one 'adjusted' move of -3 ({m})")
    r = stock({"action": "set", "counts": {"wh1": 0, "wh2": 0, "wh3": 0}})
    m = move_rows(pid)[n2 + 1:]
    ok(r.status == 200 and counts(pid) == {"wh1": 0, "wh2": 0} and len(m) == 1 and m[0]["qty"] == -1 and r.json.get("total") == 0, f"set wh2 to 0 -> one 'adjusted' move of -1 ({m})")
    ok(stock({"action": "set", "counts": {"wh1": 0, "wh2": 0}}).status == 400, "set with no change -> 400")
    ok(stock({"action": "add", "warehouseId": "no-such-wh", "qty": 1}).status == 400, "unknown warehouse -> 400")
    ok(stock({"action": "add", "warehouseId": "wh1", "qty": 0}).status == 400, "0 units -> 400")
    ok(stock({"action": "add", "warehouseId": "wh1", "qty": 1}, who=ac).status == 403, "accounts calling stock.apply -> 403")
    cp = cat_product()
    ok(cp and cp.get("soldOut") is True and not any(k in cp for k in ("stock", "qty", "allPrices")), f"total 0 -> reseller catalogue shows soldOut true and no counts ({cp})")
    ok(stock({"action": "add", "warehouseId": "wh3", "qty": 2}, who=sa).status == 200 and counts(pid).get("wh3") == 2, "Super Admin can change stock too")

    # Opening stock on a new product.
    r = act(st, "product.save", {**base, "code": "E2EP-2", "name": "E2E Opening", "openingStock": {"wh1": 2, "wh3": 1}})
    pid2 = (r.json or {}).get("id")
    m2 = move_rows(pid2) if pid2 else []
    ok(r.status == 200 and counts(pid2) == {"wh1": 2, "wh3": 1} and sorted((x["warehouse_id"], x["qty"], x["reason"]) for x in m2) == [("wh1", 2, "added"), ("wh3", 1, "added")], f"opening stock writes stock rows and 'added' moves ({counts(pid2) if pid2 else r.json})")
    ok(act(st, "product.save", {**base, "code": "E2EP-3", "openingStock": {"no-such-wh": 1}}).status == 400, "opening stock in an unknown warehouse -> 400")

    # Sync brings the product and stock; delete tombstones both.
    s1 = sync(st)
    ok(any(x["id"] == pid2 for x in s1.json["rows"]["products"]) and any(x["productId"] == pid2 for x in s1.json["rows"]["stock"]), "staff sync has the new product and its stock")
    r = act(st, "product.delete", {"id": pid2})
    ok(r.status == 200 and not d1(f"SELECT id FROM products WHERE id = '{pid2}'") and counts(pid2) == {}, "product.delete removes the product and its stock")
    tombs = {(t["tbl"], t["row_id"]) for t in d1("SELECT tbl, row_id FROM tombstones WHERE tbl IN ('products', 'stock')")}
    ok(("products", pid2) in tombs and ("stock", f"{pid2}|wh1") in tombs and ("stock", f"{pid2}|wh3") in tombs, "tombstones for the product and its stock rows")
    ok(act(st, "product.delete", {"id": pid2}).status == 404, "deleting it again -> 404")
    ok(act(ac, "product.delete", {"id": pid}).status == 403, "accounts calling product.delete -> 403")

    audit = {x["action"] for x in d1("SELECT DISTINCT action FROM audit_log")}
    ok({"product.save", "product.delete", "stock.apply"} <= audit, "product and stock changes write audit rows")

    products_ui(p, brand)


def products_ui(p, brand):
    """Products and Stock pages in the browser: add a product with a photo from a file, then add stock."""
    import os
    import tempfile

    png = os.path.join(tempfile.gettempdir(), "vk-e2e-watch.png")
    try:
        from PIL import Image, ImageDraw

        img = Image.new("RGB", (1600, 1600), (245, 245, 245))
        ImageDraw.Draw(img).ellipse((400, 400, 1200, 1200), fill=(22, 22, 22))
        img.save(png)
    except ImportError:
        with open(png, "wb") as f:
            f.write(base64.b64decode(TINY_WEBP))

    br = browser(p)
    bc = context(br, viewport={"width": 1440, "height": 900})
    bc.add_init_script("for (const r of ['super','staff','accounts']) localStorage.setItem('vk.guide.seen.' + r, '1')")
    pg = bc.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "401" not in m.text and errors.append(m.text))
    d1("DELETE FROM auth_failures")
    pg.goto(BASE + "/vk-admin", wait_until="load")
    pg.wait_for_selector("#admin-id", timeout=20000)
    pg.fill("#admin-id", P_STAFF)
    pg.fill("#admin-pw", PW)
    pg.click("button[type=submit]")
    pg.wait_for_url("**/vk-admin/home", timeout=20000)

    pg.goto(BASE + "/vk-admin/products", wait_until="load")
    pg.get_by_text("E2E Navigator II").first.wait_for(timeout=20000)
    pg.get_by_role("button", name="Add product").first.click()
    dlg = pg.locator("dialog[open]")
    dlg.wait_for(timeout=10000)
    dlg.locator("input[type=file]").set_input_files(png)
    try:
        dlg.locator("img[src^='/api/media/']").first.wait_for(timeout=20000)
        ok(True, "a photo picked from a file is resized, uploaded and shown")
    except Exception:
        ok(False, "a photo picked from a file is resized, uploaded and shown")
    src = dlg.locator("img[src^='/api/media/']").first.get_attribute("src") or ""
    mime = d1(f"SELECT mime, size FROM photos WHERE id = '{src.rsplit('/', 1)[-1]}'", db="vk-watches-media")
    ok(bool(mime) and mime[0]["mime"] in ("image/webp", "image/jpeg") and mime[0]["size"] <= 250_000, f"the uploaded photo is a small WebP/JPEG ({mime})")
    dlg.get_by_placeholder("e.g. Heritage Diver 41").fill("E2E From Browser")
    dlg.locator("label", has_text="Product code").locator("input").fill("E2EP-UI")
    dlg.locator("label", has_text="Brand").locator("select").select_option(value=brand)
    dlg.get_by_role("button", name="Women", exact=True).click()
    for label, value in (("Wholesale", "1200"), ("Reseller", "1500"), ("Normal", "1900")):
        dlg.locator("label").filter(has=pg.get_by_text(label, exact=True)).locator("input").fill(value)
    dlg.get_by_role("button", name="Add product", exact=True).click()
    row = []
    for _ in range(30):
        row = d1("SELECT id, photos, price_regular FROM products WHERE code = 'E2EP-UI'")
        if row:
            break
        time.sleep(0.5)
    ok(bool(row) and json.loads(row[0]["photos"]) == [src] and row[0]["price_regular"] == 1900, f"the product form saves to D1 with the photo ({row})")
    try:
        dlg.wait_for(state="detached", timeout=10000)
        ok(True, "the product form closes after saving")
    except Exception:
        ok(False, "the product form closes after saving")
    pg.screenshot(path=f"{os.environ.get('TEMP', '.')}/vk-products.png")

    pg.goto(BASE + "/vk-admin/stock", wait_until="load")
    item = pg.locator("li", has_text="E2E From Browser")
    item.first.wait_for(timeout=20000)
    item.first.get_by_role("button", name="Add", exact=True).click()
    dlg = pg.locator("dialog[open]")
    dlg.get_by_role("button", name="Review").click()
    dlg.get_by_role("button", name="Yes, add stock").click()
    # The toast stays 3.2 s, so look for it before the (slow) d1 checks.
    try:
        pg.get_by_text("E2E From Browser: stock saved (1 total)").first.wait_for(timeout=10000)
        ok(True, "the Stock page shows the saved toast")
    except Exception:
        ok(False, "the Stock page shows the saved toast")
    pid = row[0]["id"] if row else ""
    got = {}
    for _ in range(30):
        got = counts(pid)
        if got:
            break
        time.sleep(0.5)
    ok(got == {"wh1": 1}, f"the Stock page adds 1 unit in Warehouse 1 ({got})")
    # A refused change keeps the dialog open with the error.
    item.first.get_by_role("button", name="Remove", exact=True).click()
    dlg = pg.locator("dialog[open]")
    # The reason chips sit inside a <label>, so pick them by text, not by role.
    dlg.locator("button[aria-pressed]", has_text="Damaged").click()
    dlg.get_by_role("button", name="Review").click()
    # Someone else sold the last unit while this dialog was open.
    d1(f"UPDATE stock SET qty = 0 WHERE product_id = '{pid}'")
    dlg.get_by_role("button", name="Yes, remove stock").click()
    try:
        pg.get_by_text("Only 0 in Warehouse 1.").first.wait_for(timeout=10000)
        ok(dlg.count() == 1, "a refused stock change shows the error and keeps the dialog open")
    except Exception:
        ok(False, "a refused stock change shows the error and keeps the dialog open")
    pg.screenshot(path=f"{os.environ.get('TEMP', '.')}/vk-stock.png")
    errors = [e for e in errors if "409" not in e]
    ok(not errors, f"no page or console errors on Products and Stock {errors[:3]}")
    br.close()


# ======================================================================
# --part money (stage 5): sales, mark paid, returns, Money Manager, recurring + cron
# ======================================================================

import calendar
import re
import uuid
from datetime import datetime, timezone

M_STAFF = "e2e-money-staff"
M_ACC = "e2e.money.accounts"
MOB_MONEY = "9123400007"
IST = 19_800_000
DAY = 86_400_000
LOCKED = "Change this from Sales or Returns."
NO_ACCOUNT = "This payment mode has no account. Set it in Payment modes."


def run_cron(ctx):
    for path in ("/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*", "/cdn-cgi/handler/scheduled?cron=*/15+*+*+*+*"):
        if api(ctx, "GET", path, origin=None).status == 200:
            return path
    return None


def ist_advance(at, repeat, anchor):
    """Same as advance() in src/lib/admin/money.ts (India time)."""
    if repeat == "weekly":
        return at + 7 * DAY
    x = datetime.fromtimestamp((at + IST) / 1000, tz=timezone.utc)
    y, m = (x.year + x.month // 12, x.month % 12 + 1) if repeat == "monthly" else (x.year + 1, x.month)
    d = min(anchor, calendar.monthrange(y, m)[1])
    return int(datetime(y, m, d, x.hour, x.minute, tzinfo=timezone.utc).timestamp() * 1000) - IST


def ist_day(t):
    x = datetime.fromtimestamp((t + IST) / 1000, tz=timezone.utc)
    return x


def day_key(t):
    x = ist_day(t)
    return f"{x.year}-{x.month}-{x.day}"


def fmt_inr(n):
    """formatPrice(): en-IN grouping, e.g. 105000 -> ₹1,05,000."""
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ",".join(parts) + "," + tail
    return ("-" if n < 0 else "") + "₹" + s


def full_rows(ctx):
    """Full paged sync as the panel does it; rows merged by id per table."""
    out, cursors = {}, None
    for _ in range(50):
        r = sync(ctx, cursors=cursors)
        for k, rows in (r.json or {}).get("rows", {}).items():
            for row in rows:
                out.setdefault(k, {})[row["id"]] = row
        cursors = {**(cursors or {}), **(r.json or {}).get("cursors", {})}
        if not (r.json or {}).get("more"):
            break
    return {k: list(v.values()) for k, v in out.items()}


def panel_balances(ctx):
    """accountBalance() from src/lib/admin/money.ts, on synced rows."""
    rows = full_rows(ctx)
    bal = {a["id"]: a["openingBalance"] for a in rows.get("accounts", [])}
    for t in rows.get("txns", []):
        if t["kind"] == "income":
            bal[t["accountId"]] = bal.get(t["accountId"], 0) + t["amount"]
        elif t["kind"] == "expense":
            bal[t["accountId"]] = bal.get(t["accountId"], 0) - t["amount"]
        else:
            bal[t["accountId"]] = bal.get(t["accountId"], 0) - t["amount"]
            bal[t["toAccountId"]] = bal.get(t["toAccountId"], 0) + t["amount"]
    return bal


def db_balance(acc_id):
    return d1(
        "SELECT a.opening_balance"
        " + COALESCE((SELECT SUM(CASE kind WHEN 'income' THEN amount ELSE -amount END) FROM txns WHERE account_id = a.id), 0)"
        " + COALESCE((SELECT SUM(amount) FROM txns WHERE kind = 'transfer' AND to_account_id = a.id), 0) AS b"
        f" FROM accounts a WHERE a.id = '{acc_id}'"
    )[0]["b"]


def money_setup():
    cust = f"(SELECT id FROM customers WHERE mobile = '{MOB_MONEY}')"
    sales = f"(SELECT id FROM sales WHERE customer_id IN {cust})"
    accs = "(SELECT id FROM accounts WHERE name LIKE 'E2EM %')"
    recs = f"(SELECT id FROM recurring WHERE note LIKE 'E2EM%' OR account_id IN {accs})"
    d1(
        "DELETE FROM auth_failures; "
        "UPDATE users SET pass_hash = NULL WHERE id = 'super'; "
        "DELETE FROM users WHERE login LIKE 'e2e-money%' OR login LIKE 'e2e.money%'; "
        f"DELETE FROM txns WHERE sale_id IN {sales} OR note LIKE 'E2EM%' OR recurring_id IN {recs} OR account_id IN {accs} OR to_account_id IN {accs}; "
        f"DELETE FROM returns WHERE sale_id IN {sales}; "
        f"DELETE FROM sales WHERE customer_id IN {cust}; "
        f"DELETE FROM customer_lists WHERE customer_id IN {cust}; "
        f"DELETE FROM customers WHERE mobile = '{MOB_MONEY}'; "
        f"DELETE FROM recurring WHERE id IN {recs}; "
        "DELETE FROM payment_modes WHERE name LIKE 'E2EM %'; "
        "DELETE FROM accounts WHERE name LIKE 'E2EM %'; "
        "DELETE FROM money_categories WHERE name LIKE 'E2EM %'; "
        "DELETE FROM budgets WHERE id <> 'total' AND id NOT IN (SELECT id FROM money_categories); "
        "DELETE FROM stock_moves WHERE product_id LIKE 'e2em-%'; "
        "DELETE FROM customer_lists WHERE product_id LIKE 'e2em-%'; "
        "DELETE FROM stock WHERE product_id LIKE 'e2em-%'; "
        "DELETE FROM products WHERE id LIKE 'e2em-%'; "
        "DELETE FROM brands WHERE id = 'e2em-b1'; "
        "UPDATE meta SET v = v + 1 WHERE k IN ('seq', 'cat_seq'); "
        "INSERT INTO brands (id, name, ver) VALUES ('e2em-b1', 'E2EM Maker', (SELECT v FROM meta WHERE k='seq')); "
        "INSERT INTO products (id, code, name, brand_id, category_ids, price_wholesale, price_reseller, price_regular, photos, specs, hidden, created_at, ver) VALUES "
        "('e2em-p1', 'E2EM-1', 'E2EM Diver', 'e2em-b1', json_array('cat-men'), 1000, 1500, 2000, '[]', '[]', 0, 1700000000100, (SELECT v FROM meta WHERE k='seq')), "
        "('e2em-p2', 'E2EM-2', 'E2EM Dress', 'e2em-b1', json_array('cat-women'), 3000, 3500, 4000, '[]', '[]', 0, 1700000000101, (SELECT v FROM meta WHERE k='seq')), "
        "('e2em-p3', 'E2EM-3', 'E2EM Browser Watch', 'e2em-b1', json_array('cat-unisex'), 700, 800, 900, '[]', '[]', 0, 1700000000102, (SELECT v FROM meta WHERE k='seq')); "
        "INSERT INTO stock (id, product_id, warehouse_id, qty, ver) VALUES "
        "('e2em-p1|wh1', 'e2em-p1', 'wh1', 5, (SELECT v FROM meta WHERE k='seq')), "
        "('e2em-p1|wh2', 'e2em-p1', 'wh2', 3, (SELECT v FROM meta WHERE k='seq')), "
        "('e2em-p2|wh1', 'e2em-p2', 'wh1', 2, (SELECT v FROM meta WHERE k='seq')), "
        "('e2em-p3|wh1', 'e2em-p3', 'wh1', 20, (SELECT v FROM meta WHERE k='seq'))"
    )


def stock_of(pid):
    return {r["warehouse_id"]: r["qty"] for r in d1(f"SELECT warehouse_id, qty FROM stock WHERE product_id = '{pid}'")}


def money(p):
    money_setup()
    sa, r = login(p, SUPER, INITIAL)
    ok(r.status == 200, f"Super Admin signs in ({r.status})")
    act(sa, "team.create", {"name": "E2E Money Staff", "login": M_STAFF, "role": "staff", "password": PW})
    act(sa, "team.create", {"name": "E2E Money Accounts", "login": M_ACC, "role": "accounts", "password": PW})
    st, r = login(p, M_STAFF, PW)
    ok(r.status == 200, f"staff signs in ({r.status})")
    ac, r = login(p, M_ACC, PW)
    ok(r.status == 200, f"accounts signs in ({r.status})")

    # ---------- set-up through the API (accounts role) ----------
    r = act(ac, "account.save", {"name": "E2EM Cash", "group": "cash", "openingBalance": 1000})
    cash = (r.json or {}).get("id")
    ok(r.status == 200 and cash, f"accounts adds an account with an opening balance ({r.status} {r.json})")
    bank = act(ac, "account.save", {"name": "E2EM Bank", "group": "bank", "openingBalance": 5000}).json.get("id")
    ok(act(ac, "account.save", {"name": "e2em cash", "group": "cash", "openingBalance": 0}).status == 409, "a second account with the same name (any case) -> 409")
    mode = act(ac, "paymentMode.add", {"name": "E2EM Pay", "accountId": cash}).json.get("id")
    noacc = act(ac, "paymentMode.add", {"name": "E2EM NoAcc", "accountId": bank}).json.get("id")
    act(ac, "paymentMode.update", {"id": noacc, "accountId": None})
    r = act(ac, "customer.add", {"name": "E2EM Buyer", "mobile": MOB_MONEY, "type": "reseller", "kind": "business", "businessName": "E2EM Traders"})
    cust = (r.json or {}).get("id")
    ok(r.status == 200 and cust, f"accounts adds a B2B customer ({r.status})")

    def sale(input_, who=None):
        return act(who or ac, "sale.create", {"customerId": cust, "customerType": "reseller", "note": "", **input_})

    def txns_where(cond):
        return d1(f"SELECT id, kind, amount, account_id, category_id, source, note FROM txns WHERE {cond}")

    # ---------- roles ----------
    r = sale({"id": str(uuid.uuid4()), "lines": [{"productId": "e2em-p1", "qty": 1, "rate": None}], "status": "unpaid"}, who=st)
    ok(r.status == 403, f"staff calling sale.create -> 403 ({r.status})")
    ok(act(st, "txn.save", {}).status == 403 and act(st, "money.runDue", {}).status == 403, "staff calling Money Manager actions -> 403")

    # ---------- paid sale ----------
    no0 = d1("SELECT v FROM meta WHERE k = 'sale_no'")[0]["v"]
    s1 = str(uuid.uuid4())
    r = sale({"id": s1, "lines": [{"productId": "e2em-p1", "qty": 6, "rate": None}], "status": "paid", "paymentModeId": mode})
    ok(r.status == 200 and r.json.get("no") == no0 + 1, f"accounts records a Paid sale of 6 (no {no0 + 1}) ({r.status} {r.json})")
    s1_no = (r.json or {}).get("no")
    t = txns_where(f"sale_id = '{s1}'")
    ok(len(t) == 1 and t[0]["source"] == "sale" and t[0]["kind"] == "income" and t[0]["amount"] == 9000 and t[0]["account_id"] == cash and t[0]["category_id"] == "mc-sales",
       f"exactly one source='sale' income of 9,000 (6 x reseller 1,500) into the mode's account ({t})")
    ok(t and t[0]["note"] == f"Sale #{s1_no} · E2EM Buyer", f"its note is 'Sale #<no> · <customer>' ({t[0]['note'] if t else ''})")
    ok(stock_of("e2em-p1") == {"wh1": 0, "wh2": 2}, f"stock taken from the fullest warehouse first ({stock_of('e2em-p1')})")
    row = d1(f"SELECT items, payment_status, payment_mode_id, paid_at, customer_name, mobile, customer_type FROM sales WHERE id = '{s1}'")[0]
    items = json.loads(row["items"])
    ok(sorted((i["warehouseId"], i["qty"], i["rate"]) for i in items) == [("wh1", 5, 1500), ("wh2", 1, 1500)] and row["payment_status"] == "paid" and row["paid_at"],
       f"sale items split per warehouse at the reseller rate, Paid ({items})")
    mv = d1(f"SELECT warehouse_id, qty, reason, note FROM stock_moves WHERE product_id = 'e2em-p1' AND reason = 'sale'")
    ok(sorted((m["warehouse_id"], m["qty"]) for m in mv) == [("wh1", -5), ("wh2", -1)] and all(m["note"] == f"Sale #{s1_no}" for m in mv), f"one 'sale' move per warehouse ({mv})")
    pb = panel_balances(ac)
    ok(pb.get(cash) == 10000 and db_balance(cash) == 10000, f"E2EM Cash balance = 1,000 opening + 9,000 (panel {pb.get(cash)})")

    r = sale({"id": s1, "lines": [{"productId": "e2em-p1", "qty": 6, "rate": None}], "status": "paid", "paymentModeId": mode})
    ok(r.status == 200 and r.json.get("no") == s1_no, f"sending the same sale id again returns the same no ({r.json})")
    ok(len(txns_where(f"sale_id = '{s1}'")) == 1 and stock_of("e2em-p1") == {"wh1": 0, "wh2": 2} and d1("SELECT v FROM meta WHERE k = 'sale_no'")[0]["v"] == s1_no,
       "... and still one txn, the same stock and the same sale_no")

    # ---------- refused sales ----------
    snap = "SELECT (SELECT v FROM meta WHERE k = 'sale_no') AS no, (SELECT COUNT(*) FROM txns) AS t, (SELECT COUNT(*) FROM sales) AS s, (SELECT group_concat(id || ':' || qty) FROM stock WHERE product_id LIKE 'e2em-%') AS st"
    before = d1(snap)[0]
    r = sale({"id": str(uuid.uuid4()), "lines": [{"productId": "e2em-p2", "qty": 1, "rate": None}, {"productId": "e2em-p1", "qty": 3, "rate": None}], "status": "paid", "paymentModeId": mode})
    ok(r.status == 409 and r.json.get("error") == "E2EM Diver doesn't have enough stock now. Check the quantities.", f"a sale for more than stock -> 409 ({r.status} {r.json})")
    r = sale({"id": str(uuid.uuid4()), "lines": [{"productId": "e2em-p1", "qty": 1, "rate": None}], "status": "paid", "paymentModeId": noacc})
    ok(r.status == 400 and r.json.get("error") == NO_ACCOUNT, f"paid with a mode that has no account -> 400 ({r.json})")
    ok(sale({"id": str(uuid.uuid4()), "lines": [{"productId": "e2em-p1", "qty": 1, "rate": None}], "status": "paid"}).status == 400, "Paid without a payment mode -> 400")
    ok(sale({"id": str(uuid.uuid4()), "lines": [], "status": "unpaid"}).status == 400, "no watches -> 400")
    ok(sale({"id": "not-a-uuid", "lines": [{"productId": "e2em-p1", "qty": 1, "rate": None}], "status": "unpaid"}).status == 400, "a sale id that is not a UUID -> 400")
    ok(sale({"id": str(uuid.uuid4()), "lines": [{"productId": "e2em-p1", "qty": 1, "rate": 0}], "status": "unpaid"}).status == 400, "a rate of 0 -> 400")
    ok(d1(snap)[0] == before, f"refused sales change nothing: stock, sale_no, sales and txns ({before})")

    # ---------- Not paid, then mark paid ----------
    s2 = str(uuid.uuid4())
    r = sale({"id": s2, "lines": [{"productId": "e2em-p2", "qty": 1, "rate": 3333}], "status": "unpaid"})
    ok(r.status == 200 and not txns_where(f"sale_id = '{s2}'"), f"a Not paid sale posts no txn ({r.status})")
    ok(json.loads(d1(f"SELECT items FROM sales WHERE id = '{s2}'")[0]["items"])[0]["rate"] == 3333, "a changed rate is kept on the sale line")
    ok(act(ac, "sale.markPaid", {"saleId": s2, "paymentModeId": noacc}).json.get("error") == NO_ACCOUNT, "mark paid with a mode without account -> 400")
    r1 = act(ac, "sale.markPaid", {"saleId": s2, "paymentModeId": mode})
    r2 = act(ac, "sale.markPaid", {"saleId": s2, "paymentModeId": mode})
    t = txns_where(f"sale_id = '{s2}'")
    ok(r1.status == 200 and r2.status == 409 and r2.json.get("error") == "Already paid", f"markPaid twice -> 200 then 409 Already paid ({r1.status} {r2.status})")
    ok(len(t) == 1 and t[0]["amount"] == 3333, f"... and exactly one income txn of the net 3,333 ({t})")

    # ---------- returns of a paid sale ----------
    rt1 = str(uuid.uuid4())
    rno0 = d1("SELECT v FROM meta WHERE k = 'return_no'")[0]["v"]
    r = act(ac, "return.create", {"id": rt1, "saleId": s1, "lines": [{"productId": "e2em-p1", "warehouseId": "wh3", "qty": 2}], "reason": "E2EM strap", "refundModeId": mode})
    ok(r.status == 200 and r.json.get("no") == rno0 + 1, f"return 2 of the paid sale ({r.status} {r.json})")
    t = txns_where(f"return_id = '{rt1}'")
    ok(len(t) == 1 and t[0]["source"] == "refund" and t[0]["kind"] == "expense" and t[0]["amount"] == 3000 and t[0]["account_id"] == cash and t[0]["category_id"] == "mc-refunds",
       f"exactly one source='refund' expense of 3,000 (the returned value) ({t})")
    ok(t and t[0]["note"] == f"Return #R{rno0 + 1} · sale #{s1_no} · E2EM Buyer", f"refund note ({t[0]['note'] if t else ''})")
    ok(stock_of("e2em-p1") == {"wh1": 0, "wh2": 2, "wh3": 2}, f"returned units go into the chosen warehouse ({stock_of('e2em-p1')})")
    r = act(ac, "return.create", {"id": rt1, "saleId": s1, "lines": [{"productId": "e2em-p1", "warehouseId": "wh3", "qty": 2}], "refundModeId": mode})
    ok(r.status == 200 and r.json.get("no") == rno0 + 1 and len(txns_where(f"return_id = '{rt1}'")) == 1 and stock_of("e2em-p1").get("wh3") == 2,
       "sending the same return id again returns the same no, one refund, same stock")
    before = d1("SELECT (SELECT v FROM meta WHERE k = 'return_no') AS no, (SELECT COUNT(*) FROM txns) AS t")[0]
    r = act(ac, "return.create", {"id": str(uuid.uuid4()), "saleId": s1, "lines": [{"productId": "e2em-p1", "warehouseId": "wh1", "qty": 5}], "refundModeId": mode})
    ok(r.status == 409 and "can still be returned" in (r.json or {}).get("error", ""), f"returning more than sold minus returned -> 409 ({r.status} {r.json})")
    ok(act(ac, "return.create", {"id": str(uuid.uuid4()), "saleId": s1, "lines": [{"productId": "e2em-p1", "warehouseId": "wh1", "qty": 1}]}).status == 400, "return of a paid sale without a refund mode -> 400")
    ok(act(ac, "return.create", {"id": str(uuid.uuid4()), "saleId": s1, "lines": [{"productId": "e2em-p2", "warehouseId": "wh1", "qty": 1}], "refundModeId": mode}).status == 400, "returning a watch that is not in the sale -> 400")
    ok(d1("SELECT (SELECT v FROM meta WHERE k = 'return_no') AS no, (SELECT COUNT(*) FROM txns) AS t")[0] == before, "refused returns change nothing")
    pb = panel_balances(ac)
    ok(pb.get(cash) == 1000 + 9000 + 3333 - 3000 and db_balance(cash) == pb.get(cash), f"E2EM Cash = 1,000 + 9,000 + 3,333 - 3,000 (panel {pb.get(cash)})")

    # ---------- return of a Not paid sale, then mark paid ----------
    s3 = str(uuid.uuid4())
    r = sale({"id": s3, "lines": [{"productId": "e2em-p2", "qty": 1, "rate": None}, {"productId": "e2em-p1", "qty": 2, "rate": None}], "status": "unpaid"})
    ok(r.status == 200, f"a Not paid sale of 3,500 + 2 x 1,500 ({r.status} {r.json})")
    rt2 = str(uuid.uuid4())
    r = act(ac, "return.create", {"id": rt2, "saleId": s3, "lines": [{"productId": "e2em-p1", "warehouseId": "wh1", "qty": 1}], "reason": ""})
    ok(r.status == 200 and not txns_where(f"return_id = '{rt2}'"), f"return of a Not paid sale posts no txn ({r.status})")
    ok(d1(f"SELECT refund_mode_id FROM returns WHERE id = '{rt2}'")[0]["refund_mode_id"] == "", "... and stores no refund mode")
    act(ac, "sale.markPaid", {"saleId": s3, "paymentModeId": mode})
    t = txns_where(f"sale_id = '{s3}' AND source = 'sale'")
    ok(len(t) == 1 and t[0]["amount"] == 3500 + 3000 - 1500, f"a later markPaid posts total minus returned = 5,000 ({t})")

    # ---------- Money Manager entries ----------
    def txn(input_, who=None):
        return act(who or ac, "txn.save", input_)

    now = int(time.time() * 1000)
    r = txn({"id": str(uuid.uuid4()), "kind": "transfer", "amount": 500, "at": now, "accountId": cash, "toAccountId": cash, "note": "E2EM same"})
    ok(r.status == 400, f"transfer with the same from and to account -> 400 ({r.status} {r.json})")
    tr = str(uuid.uuid4())
    r = txn({"id": tr, "kind": "transfer", "amount": 500, "at": now, "accountId": cash, "toAccountId": bank, "note": "E2EM transfer"})
    ok(r.status == 200, f"transfer 500 from E2EM Cash to E2EM Bank ({r.status} {r.json})")
    ex = str(uuid.uuid4())
    r = txn({"id": ex, "kind": "expense", "amount": 200, "at": now, "accountId": bank, "categoryId": "mc-rent", "note": "E2EM rent"})
    ok(r.status == 200 and d1(f"SELECT source, by_line FROM txns WHERE id = '{ex}'")[0]["source"] == "manual", "a manual expense is saved as source 'manual'")
    r = txn({"id": ex, "kind": "expense", "amount": 250, "at": now, "accountId": bank, "categoryId": "mc-rent", "note": "E2EM rent"})
    ok(r.status == 200 and d1(f"SELECT amount FROM txns WHERE id = '{ex}'")[0]["amount"] == 250, "editing a manual entry saves the new amount")
    ok(txn({"id": str(uuid.uuid4()), "kind": "income", "amount": 1, "at": now, "accountId": bank, "categoryId": "mc-rent"}).status == 400, "income with an expense category -> 400")
    ok(txn({"id": str(uuid.uuid4()), "kind": "income", "amount": 1, "at": now, "accountId": bank, "categoryId": "mc-sales"}).status == 400, "a manual entry in the system Sales category -> 400")
    ok(txn({"id": str(uuid.uuid4()), "kind": "expense", "amount": 0, "at": now, "accountId": bank, "categoryId": "mc-rent"}).status == 400, "amount 0 -> 400")
    sale_txn = txns_where(f"sale_id = '{s1}'")[0]
    r = txn({"id": sale_txn["id"], "kind": "income", "amount": 1, "at": now, "accountId": cash, "categoryId": "mc-sales"})
    ok(r.status == 409 and r.json.get("error") == LOCKED, f"editing a source='sale' txn -> 409 ({r.status} {r.json})")
    ok(act(ac, "txn.delete", {"id": sale_txn["id"]}).status == 409, "deleting a source='sale' txn -> 409")
    ok(d1(f"SELECT amount FROM txns WHERE id = '{sale_txn['id']}'")[0]["amount"] == 9000, "the sale txn is unchanged")
    pb = panel_balances(ac)
    exp_cash = 1000 + 9000 + 3333 - 3000 + 5000 - 500
    exp_bank = 5000 + 500 - 250
    ok(pb.get(cash) == exp_cash and pb.get(bank) == exp_bank and db_balance(cash) == exp_cash and db_balance(bank) == exp_bank,
       f"balances after the transfer and expense: cash {pb.get(cash)} (want {exp_cash}), bank {pb.get(bank)} (want {exp_bank})")
    r = act(ac, "txn.delete", {"id": ex})
    ok(r.status == 200 and not d1(f"SELECT id FROM txns WHERE id = '{ex}'") and d1(f"SELECT id FROM tombstones WHERE id = 'txns:{ex}'"), "deleting a manual entry removes it (with a tombstone)")
    ok(panel_balances(ac).get(bank) == exp_bank + 250, "... and the bank balance goes back up")

    # ---------- accounts ----------
    ok(act(ac, "account.delete", {"id": cash}).status == 409, "deleting an account with entries -> 409")
    spare = act(ac, "account.save", {"name": "E2EM Spare", "group": "wallet", "openingBalance": 0}).json.get("id")
    r = act(ac, "account.save", {"id": spare, "name": "E2EM Spare 2", "group": "card", "openingBalance": -50, "active": False})
    row = d1(f"SELECT name, grp, opening_balance, active FROM accounts WHERE id = '{spare}'")[0]
    ok(r.status == 200 and row == {"name": "E2EM Spare 2", "grp": "card", "opening_balance": -50, "active": 0}, f"editing an account saves name, type, opening balance and in-use ({row})")
    ok(act(ac, "account.delete", {"id": spare}).status == 200 and not d1(f"SELECT id FROM accounts WHERE id = '{spare}'"), "an unused account can be deleted")

    # ---------- money categories ----------
    r = act(ac, "moneyCategory.add", {"kind": "expense", "name": "E2EM Fuel"})
    cat = (r.json or {}).get("id")
    ok(r.status == 200 and cat, "add an expense category")
    ok(act(ac, "moneyCategory.add", {"kind": "expense", "name": "e2em fuel"}).status == 409, "the same name again (any case) -> 409")
    ok(act(ac, "moneyCategory.rename", {"id": cat, "name": "E2EM Fuel 2"}).status == 200 and d1(f"SELECT name FROM money_categories WHERE id = '{cat}'")[0]["name"] == "E2EM Fuel 2", "rename it")
    ok(act(ac, "moneyCategory.rename", {"id": "mc-sales", "name": "E2EM Sales"}).status == 400, "renaming a system category -> 400")
    ok(act(ac, "moneyCategory.delete", {"id": "mc-refunds"}).status == 400, "deleting a system category -> 400")
    act(ac, "budget.set", {"id": cat, "amount": 900})
    r = act(ac, "moneyCategory.delete", {"id": cat})
    ok(r.status == 200 and not d1(f"SELECT id FROM money_categories WHERE id = '{cat}'") and not d1(f"SELECT id FROM budgets WHERE id = '{cat}'"), "delete it (its budget goes too)")
    used = act(ac, "moneyCategory.add", {"kind": "income", "name": "E2EM Commission"}).json.get("id")
    txn({"id": str(uuid.uuid4()), "kind": "income", "amount": 10, "at": now, "accountId": bank, "categoryId": used, "note": "E2EM commission"})
    ok(act(ac, "moneyCategory.delete", {"id": used}).status == 409, "deleting a category in use -> 409")

    # ---------- budgets ----------
    r = act(ac, "budget.set", {"id": "mc-transport", "amount": 5000})
    ok(r.status == 200 and d1("SELECT amount FROM budgets WHERE id = 'mc-transport'")[0]["amount"] == 5000, "budget.set for an expense category")
    act(ac, "budget.set", {"id": "mc-transport", "amount": 6000})
    ok(d1("SELECT amount FROM budgets WHERE id = 'mc-transport'")[0]["amount"] == 6000, "setting it again changes the amount")
    ok(act(ac, "budget.set", {"id": "mc-sales", "amount": 5}).status == 400, "a budget on an income category -> 400")
    ok(act(ac, "budget.delete", {"id": "mc-transport"}).status == 200 and not d1("SELECT id FROM budgets WHERE id = 'mc-transport'"), "budget.delete removes it")

    # ---------- recurring + cron ----------
    anon = request_context(p)
    later = now + 30 * DAY
    rid = str(uuid.uuid4())
    r = act(ac, "recurring.save", {"id": rid, "kind": "expense", "amount": 700, "accountId": bank, "categoryId": "mc-rent", "note": "E2EM monthly rent",
                                   "repeat": "monthly", "nextAt": later, "anchorDay": ist_day(later).day})
    ok(r.status == 200 and r.json.get("posted") == 0, f"a monthly repeat starting next month posts nothing yet ({r.json})")
    due = now - 3_600_000
    anchor = ist_day(due).day
    d1(f"UPDATE recurring SET next_at = {due}, anchor_day = {anchor} WHERE id = '{rid}'")
    path = run_cron(anon)
    run_cron(anon)
    ok(path is not None, f"local cron endpoint answers ({path})")
    t = d1(f"SELECT occurrence, amount, at, source FROM txns WHERE recurring_id = '{rid}'")
    ok(len(t) == 1 and t[0]["occurrence"] == f"{rid}:{day_key(due)}" and t[0]["amount"] == 700 and t[0]["at"] == due and t[0]["source"] == "recurring",
       f"made due and the cron run twice -> exactly one txn for that occurrence ({t})")
    nxt = d1(f"SELECT next_at, active FROM recurring WHERE id = '{rid}'")[0]
    ok(nxt["next_at"] == ist_advance(due, "monthly", anchor) and nxt["active"] == 1, f"next_at moved on by one month in India time ({nxt['next_at']} want {ist_advance(due, 'monthly', anchor)})")
    ok(act(ac, "money.runDue", {}).json.get("posted") == 0, "money.runDue after the cron posts nothing more")

    wid = str(uuid.uuid4())
    start = now - 14 * DAY - 3_600_000
    r = act(ac, "recurring.save", {"id": wid, "kind": "transfer", "amount": 100, "accountId": cash, "toAccountId": bank, "note": "E2EM weekly",
                                   "repeat": "weekly", "nextAt": start, "anchorDay": ist_day(start).day})
    t = d1(f"SELECT at FROM txns WHERE recurring_id = '{wid}' ORDER BY at")
    ok(r.status == 200 and r.json.get("posted") == 3 and [x["at"] for x in t] == [start, start + 7 * DAY, start + 14 * DAY], f"a weekly repeat starting 2 weeks ago posts its 3 due dates at once ({r.json})")
    ok(d1(f"SELECT next_at FROM recurring WHERE id = '{wid}'")[0]["next_at"] == start + 21 * DAY, "... and its next date is next week")
    ok(act(ac, "recurring.save", {"id": wid, "kind": "transfer", "amount": 100, "accountId": cash, "toAccountId": bank, "repeat": "weekly", "nextAt": start, "anchorDay": 1}).json.get("posted") == 0
       and len(d1(f"SELECT id FROM txns WHERE recurring_id = '{wid}'")) == 3, "the same recurring id again posts nothing more")
    ok(act(ac, "recurring.save", {"kind": "transfer", "amount": 100, "accountId": cash, "toAccountId": cash, "repeat": "weekly", "nextAt": now, "anchorDay": 1}).status == 400, "a repeating transfer to the same account -> 400")
    act(ac, "recurring.toggle", {"id": wid, "active": False})
    d1(f"UPDATE recurring SET next_at = {now - 3 * DAY} WHERE id = '{wid}'")
    run_cron(anon)
    ok(len(d1(f"SELECT id FROM txns WHERE recurring_id = '{wid}'")) == 3, "a paused repeat is not posted by the cron")
    r = act(ac, "recurring.toggle", {"id": wid, "active": True})
    ok(r.status == 200 and r.json.get("posted") == 1 and len(d1(f"SELECT id FROM txns WHERE recurring_id = '{wid}'")) == 4, f"resuming it catches up the missed date ({r.json})")
    rec_txn = d1(f"SELECT id FROM txns WHERE recurring_id = '{rid}'")[0]["id"]
    ok(txn({"id": rec_txn, "kind": "expense", "amount": 750, "at": due, "accountId": bank, "categoryId": "mc-rent", "note": "E2EM monthly rent"}).status == 200, "an entry posted by a repeat can still be edited (as before)")
    ok(act(ac, "recurring.delete", {"id": rid}).status == 200 and d1(f"SELECT COUNT(*) AS n FROM txns WHERE recurring_id = '{rid}'")[0]["n"] == 1, "deleting a repeat keeps the entries it posted")

    # ---------- final balances ----------
    pb = panel_balances(ac)
    for acc in (cash, bank):
        ok(pb.get(acc) == db_balance(acc), f"panel balance = opening + income - expense +/- transfers for {acc} ({pb.get(acc)})")
    ok(sale({"id": str(uuid.uuid4()), "lines": [{"productId": "e2em-p3", "qty": 1, "rate": None}], "status": "unpaid"}, who=sa).status == 200, "Super Admin can record a sale too")
    audit = {x["action"] for x in d1("SELECT DISTINCT action FROM audit_log")}
    want = {"sale.create", "sale.markPaid", "return.create", "txn.save", "txn.delete", "account.save", "budget.set", "recurring.save"}
    ok(want <= audit, f"sales, returns and money changes write audit rows ({sorted(want - audit)})")

    money_ui(p, cust, mode, cash)


def money_ui(p, cust, mode, cash):
    """Sales, mark paid, return, repeat order and every Money Manager tab in the browser (accounts login)."""
    import os

    tmp = os.environ.get("TEMP", ".")
    br = browser(p)
    bc = context(br, viewport={"width": 1440, "height": 900})
    bc.add_init_script("for (const r of ['super','staff','accounts']) localStorage.setItem('vk.guide.seen.' + r, '1')")
    pg = bc.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "401" not in m.text and errors.append(m.text))
    d1("DELETE FROM auth_failures")
    pg.goto(BASE + "/vk-admin", wait_until="load")
    pg.wait_for_selector("#admin-id", timeout=20000)
    pg.fill("#admin-id", M_ACC)
    pg.fill("#admin-pw", PW)
    pg.click("button[type=submit]")
    pg.wait_for_url("**/vk-admin/home", timeout=20000)

    def wait_rows(sql, n, tries=30):
        rows = []
        for _ in range(tries):
            rows = d1(sql)
            if len(rows) >= n:
                break
            time.sleep(0.5)
        return rows

    def step(name, fn):
        try:
            fn()
            return True
        except Exception as e:  # noqa: BLE001
            ok(False, f"{name} ({str(e).splitlines()[0][:160]})")
            return False

    sales_sql = f"SELECT id, no, payment_status, items FROM sales WHERE customer_id = '{cust}' ORDER BY no"
    n0 = len(d1(sales_sql))

    # Record a Paid sale from the product list.
    def record():
        pg.goto(BASE + "/vk-admin/sales", wait_until="load")
        pg.get_by_role("button", name="Record sale").first.click()
        dlg = pg.locator("dialog[open]")
        dlg.get_by_role("button", name="Add E2EM Browser Watch").click()
        dlg.get_by_placeholder("Find customer by name or mobile").fill("E2EM Buyer")
        dlg.locator("button", has_text="E2EM Buyer").first.click()
        dlg.get_by_label("Paid by").select_option(value=mode)
        dlg.get_by_role("button", name="Save sale").click()
        pg.get_by_text(re.compile(r"Sale #\d+ saved")).first.wait_for(timeout=15000)

    if step("Record sale in the browser", record):
        rows = wait_rows(sales_sql, n0 + 1)
        ui_sale = rows[-1] if len(rows) > n0 else None
        t = d1(f"SELECT amount, account_id FROM txns WHERE sale_id = '{ui_sale['id']}'") if ui_sale else []
        ok(ui_sale and ui_sale["payment_status"] == "paid" and len(t) == 1 and t[0]["amount"] == 800 and t[0]["account_id"] == cash,
           f"the Record sale form saves a Paid sale and its income in D1 ({ui_sale and ui_sale['no']} {t})")
        pg.screenshot(path=f"{tmp}/vk-sales.png")

        # Return one watch from that sale.
        def ret():
            pg.goto(BASE + "/vk-admin/sales", wait_until="load")
            pg.locator("button", has_text=f"#{ui_sale['no']}").first.click()
            dlg = pg.locator("dialog[open]")
            dlg.get_by_role("button", name="Record return").click()
            dlg = pg.locator("dialog[open]")
            dlg.get_by_text("What came back?").wait_for(timeout=10000)
            dlg.locator("input[inputmode=numeric]").first.fill("1")
            dlg.get_by_role("button", name="Save return").click()
            pg.get_by_text("refund recorded").first.wait_for(timeout=15000)

        if ui_sale and step("Record return in the browser", ret):
            r = wait_rows(f"SELECT id FROM returns WHERE sale_id = '{ui_sale['id']}'", 1)
            t = d1(f"SELECT amount FROM txns WHERE source = 'refund' AND return_id = '{r[0]['id']}'") if r else []
            ok(len(r) == 1 and len(t) == 1 and t[0]["amount"] == 800, f"the return form saves the return and one refund ({t})")

    # Mark an unpaid sale as paid.
    unpaid = str(uuid.uuid4())
    r = api(pg.context.request, "POST", "/api/admin/action", {"type": "sale.create", "input": {"id": unpaid, "customerId": cust, "customerType": "reseller", "lines": [{"productId": "e2em-p3", "qty": 2, "rate": None}], "status": "unpaid"}})
    uno = (r.json or {}).get("no")

    def mark():
        pg.goto(BASE + "/vk-admin/sales", wait_until="load")
        pg.locator("button", has_text=f"#{uno}").first.click()
        dlg = pg.locator("dialog[open]")
        dlg.get_by_label("Paid by").select_option(value=mode)
        dlg.get_by_role("button", name="Mark as paid").click()
        pg.get_by_role("button", name="Yes, mark as paid").click()
        pg.get_by_text(f"Sale #{uno} marked as paid").first.wait_for(timeout=15000)

    if uno and step("Mark as paid in the browser", mark):
        t = wait_rows(f"SELECT amount FROM txns WHERE sale_id = '{unpaid}'", 1)
        ok(len(t) == 1 and t[0]["amount"] == 1600, f"Mark as paid posts one income of the net amount ({t})")

    # Repeat order from the customer's history.
    def repeat():
        pg.goto(f"{BASE}/vk-admin/customers?c={cust}", wait_until="load")
        pg.get_by_role("button", name="Repeat order").first.click()
        dlg = pg.locator("dialog[open]").last
        dlg.get_by_role("button", name="Save sale").click()
        pg.get_by_text(re.compile(r"Sale #\d+ saved")).first.wait_for(timeout=15000)

    n1 = len(d1(sales_sql))
    if step("Repeat order in the browser", repeat):
        rows = wait_rows(sales_sql, n1 + 1)
        ok(len(rows) == n1 + 1, f"Repeat order on the Customers page records a new sale for the same customer ({len(rows)} sales)")
        pg.screenshot(path=f"{tmp}/vk-customers-repeat.png")

    # Money Manager: add an entry, then every tab.
    def add_entry():
        pg.goto(BASE + "/vk-admin/money", wait_until="load")
        pg.get_by_role("button", name="Add entry").first.click()
        dlg = pg.locator("dialog[open]")
        dlg.locator("input[inputmode=numeric]").first.fill("321")
        dlg.locator("button[role=radio]", has_text="Transport").click()
        dlg.locator("textarea").fill("E2EM UI expense")
        dlg.get_by_role("button", name="Save", exact=True).click()
        pg.get_by_text("E2EM UI expense").first.wait_for(timeout=15000)

    if step("Add entry in Money Manager", add_entry):
        t = wait_rows("SELECT amount, kind, source FROM txns WHERE note = 'E2EM UI expense'", 1)
        ok(len(t) == 1 and t[0]["amount"] == 321 and t[0]["kind"] == "expense" and t[0]["source"] == "manual", f"Add entry saves a manual expense in D1 ({t})")

    bal = db_balance(cash)
    tabs = {"Stats": "By category", "Accounts": fmt_inr(bal), "Budget": "Total monthly budget", "Repeat": "E2EM weekly"}
    for tab, text in tabs.items():
        def open_tab(tab=tab, text=text):
            pg.get_by_role("button", name=tab).first.click()
            pg.get_by_text(text).first.wait_for(timeout=10000)

        if step(f"Money Manager {tab} tab", open_tab):
            ok(True, f"Money Manager {tab} tab shows '{text}'")
            pg.screenshot(path=f"{tmp}/vk-money-{tab.lower()}.png")

    def pause():
        pg.get_by_role("button", name="Repeat").first.click()
        pg.locator("li", has_text="E2EM weekly").get_by_role("button", name="Pause").click()
        pg.locator("li", has_text="E2EM weekly").get_by_role("button", name="Resume").wait_for(timeout=10000)

    if step("Pause a repeat", pause):
        ok(d1("SELECT active FROM recurring WHERE note = 'E2EM weekly'")[0]["active"] == 0, "Pause on the Repeat tab turns the repeat off in D1")

    def budget():
        pg.get_by_role("button", name="Budget").first.click()
        pg.locator("button", has_text="Transport").first.click()
        dlg = pg.locator("dialog[open]")
        dlg.locator("input[inputmode=numeric]").fill("4500")
        dlg.get_by_role("button", name="Save", exact=True).click()
        pg.get_by_text("Budget saved").first.wait_for(timeout=10000)

    if step("Set a budget", budget):
        ok((d1("SELECT amount FROM budgets WHERE id = 'mc-transport'") or [{}])[0].get("amount") == 4500, "a budget set on the Budget tab is in D1")
        act(pg.context.request, "budget.delete", {"id": "mc-transport"})

    errors = [e for e in errors if "409" not in e]
    ok(not errors, f"no page or console errors on Sales, Customers and Money Manager {errors[:3]}")
    br.close()

with sync_playwright() as pw:
    if PART == "people":
        people(pw)
    elif PART == "products":
        products(pw)
    elif PART == "money":
        money(pw)
    else:
        ok(False, f"unknown part {PART}")

finish()
