"""Data API checks against `wrangler dev` with local D1.

    python e2e/api_data.py https://localhost:8787 --part people

Parts:
  people   stage 3: sync, roles, customers, catalogue price tiers, settings, sessions, codes,
           warehouses/categories/brands/payment modes, team logins, the saved "My list" per mobile
           number, and a browser spot check of the converted admin pages.
  products stage 4: photo upload to the media D1 (dedupe, type and size checks, caching),
           product.save / product.delete, stock add / remove / move / set, Sold out in the
           customer catalogue, roles, and the Products and Stock pages in the browser.
  (money is added by a later stage)

Works on a database that api_security.py already used: it resets the Super Admin to the
first-login secret and removes its own e2e rows before starting.
"""
import base64
import hashlib
import io
import json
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
MOBILES = [MOB_TWICE, MOB_RES, MOB_A, MOB_B, MOB_ADMIN]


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

    # ---------- catalogue price tier ----------
    res = request_context(p)
    r = enter(res, code_of("reseller"), "Reseller Test", MOB_RES)
    ok(r.status == 200, f"reseller enters ({r.status})")
    res_session = (r.json or {}).get("sessionId")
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
    photo = f"/api/media/{pid_hash}"

    # ---------- products ----------
    r = act(st, "brand.add", {"name": "E2E Maker"})
    ok(r.status == 200, "staff adds a brand")
    brand = r.json.get("id")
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
    ok(bool(mime) and mime[0]["mime"] in ("image/webp", "image/jpeg") and mime[0]["size"] <= 600_000, f"the uploaded photo is a small WebP/JPEG ({mime})")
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
    pid = row[0]["id"] if row else ""
    got = {}
    for _ in range(30):
        got = counts(pid)
        if got:
            break
        time.sleep(0.5)
    ok(got == {"wh1": 1}, f"the Stock page adds 1 unit in Warehouse 1 ({got})")
    try:
        pg.get_by_text("E2E From Browser: stock saved (1 total)").first.wait_for(timeout=10000)
        ok(True, "the Stock page shows the saved toast")
    except Exception:
        ok(False, "the Stock page shows the saved toast")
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


with sync_playwright() as pw:
    if PART == "people":
        people(pw)
    elif PART == "products":
        products(pw)
    else:
        ok(False, f"unknown part {PART}")

finish()
