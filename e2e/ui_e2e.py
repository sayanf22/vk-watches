"""Stage 7: the whole production app in the browser, against local D1.

    python e2e/ui_e2e.py https://localhost:8787

Run it on a database made by scripts/reset-local-db.ps1 (it also works after the other e2e
scripts: it resets the Super Admin to the first-login secret and removes its own E2EU rows first).

Through the real screens:
  - Super Admin first sign-in with SUPER_ADMIN_INITIAL_PASSWORD (from .dev.vars);
  - Team logins: adds one staff and one accounts login, signs in as each in its own browser;
    each menu shows only that role's pages; the API refuses what the role may not do;
  - staff: adds a brand, two products with photos picked from files and three different prices,
    then Stock add / remove (with a reason) / move / set count, and sets the second product to 0;
  - Access codes: reads the three codes; a customer enters with each code and sees only that
    price, no stock numbers in the page or in /api/catalogue, and Sold out on the second product;
  - accounts: Paid sale with a new customer made from Sales (Cash balance on Money Manager rises
    by the total, one Sale entry), Not paid sale (no entry), Mark as paid (one entry, still one
    after reload), return of the paid sale (one refund), return of an unpaid sale (no entry,
    the amount due drops);
  - Money Manager: expense, income, transfer, budget and a repeating entry; the repeat is made due
    with d1 and the local cron runs twice: one entry;
  - the same mobile entering twice is one customer with 2 visits;
  - Settings: new phone and WhatsApp link show in the customer footer;
  - admin pages answer 404 without a session, /vk-admin 200; a throwaway login is locked after
    5 wrong passwords; cookie flags of __Host-vk_a and __Host-vk_c;
  - every page of each role, the catalogue, the access page and the sign-in page at 1440, 390 and
    360 px: no sideways scroll (scrollWidth - innerWidth <= 1). Screenshots in e2e/out/.
No console errors or page errors anywhere.
"""
import json
import os
import re
import tempfile
import time
import uuid
from datetime import datetime, timedelta

from lib import BASE, ROOT, api, browser, context, d1, dev_var, finish, ok, request_context, sync_playwright

SUPER = "vkwatches8@gmail.com"
INITIAL = dev_var("SUPER_ADMIN_INITIAL_PASSWORD")
PW = "E2e-Ui-Pass-1"
STAFF = "e2e-ui-staff@example.com"
ACC = "e2e.ui.accounts"
LOCK = "e2e-ui-lock"
BRAND = "E2EU Maker"
P1 = {"name": "E2EU Field Chrono", "code": "E2EU-1", "prices": {"wholesale": 2100, "reseller": 2600, "regular": 3100}, "cat": "Men"}
P2 = {"name": "E2EU Slim Quartz", "code": "E2EU-2", "prices": {"wholesale": 1100, "reseller": 1300, "regular": 1500}, "cat": "Women"}
MOB = {"wholesale": "9123400021", "reseller": "9123400022", "regular": "9123400023"}
BUYER = ("E2EU Buyer", "9123400024")
NEW_PHONE = "9876501234"
NEW_WA = "https://wa.me/919876501234"
OUT = os.path.join(ROOT, "e2e", "out")
WIDTHS = [(1440, 900), (390, 844), (360, 780)]
INIT = (
    "for (const r of ['super','staff','accounts']) localStorage.setItem('vk.guide.seen.' + r, '1');"
    "localStorage.setItem('vk.catalogue.help.seen', '1');"
)
# Menu pages per role (src/components/admin/nav.ts).
PAGES = {
    "super": ["home", "online", "codes", "team", "history", "settings", "help", "sales", "customers", "returns", "money", "payment-modes", "products", "stock", "warehouses", "categories"],
    "staff": ["home", "help", "products", "stock", "warehouses", "categories"],
    "accounts": ["home", "help", "sales", "customers", "returns", "money", "payment-modes"],
}
ERRORS = []


def rupees(n):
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


def watch(page, label):
    """Console errors and page errors count as failures (expected 401s on the sign-in page are skipped)."""
    page.on("pageerror", lambda e: ERRORS.append(f"{label} pageerror: {e}"))
    page.on("console", lambda m: m.type == "error" and "401" not in m.text and ERRORS.append(f"{label} console: {m.text} @ {page.url}"))


def step(name, fn):
    try:
        return fn()
    except Exception as e:  # noqa: BLE001
        ok(False, f"{name} ({str(e).splitlines()[0][:200]})")
        return None


def wait_rows(sql, n, tries=30):
    rows = []
    for _ in range(tries):
        rows = d1(sql)
        if len(rows) >= n:
            break
        time.sleep(0.5)
    return rows


def wait_until(fn, tries=30, delay=0.5):
    v = None
    for _ in range(tries):
        v = fn()
        if v:
            return v
        time.sleep(delay)
    return v


def act(ctx, type_, input_=None):
    return api(ctx, "POST", "/api/admin/action", {"type": type_, "input": input_ or {}})


def stock_of(code):
    return {r["warehouse_id"]: r["qty"] for r in d1(f"SELECT s.warehouse_id, s.qty FROM stock s JOIN products p ON p.id = s.product_id WHERE p.code = '{code}' AND s.qty > 0")}


def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")


def make_photo(name, color):
    path = os.path.join(tempfile.gettempdir(), name)
    from PIL import Image, ImageDraw

    img = Image.new("RGB", (1200, 1200), (245, 245, 245))
    d = ImageDraw.Draw(img)
    d.ellipse((300, 300, 900, 900), fill=color)
    d.rectangle((560, 120, 640, 300), fill=(22, 22, 22))
    img.save(path, "JPEG" if name.endswith(".jpg") else "PNG")
    return path


def setup():
    cust = "(SELECT id FROM customers WHERE mobile IN ({}))".format(",".join(f"'{m}'" for m in [*MOB.values(), BUYER[1]]))
    sales = f"(SELECT id FROM sales WHERE customer_id IN {cust})"
    pids = "(SELECT id FROM products WHERE code LIKE 'E2EU-%')"
    recs = "(SELECT id FROM recurring WHERE note LIKE 'E2EU%')"
    d1(
        "DELETE FROM auth_failures; "
        "UPDATE users SET pass_hash = NULL WHERE id = 'super'; "
        "DELETE FROM users WHERE login LIKE 'e2e-ui%' OR login LIKE 'e2e.ui%'; "
        f"DELETE FROM txns WHERE sale_id IN {sales} OR note LIKE 'E2EU%' OR recurring_id IN {recs}; "
        f"DELETE FROM recurring WHERE id IN {recs}; "
        f"DELETE FROM returns WHERE sale_id IN {sales}; "
        f"DELETE FROM sales WHERE customer_id IN {cust}; "
        f"DELETE FROM customer_lists WHERE customer_id IN {cust} OR product_id IN {pids}; "
        f"DELETE FROM customers WHERE id IN {cust}; "
        f"DELETE FROM stock_moves WHERE product_id IN {pids}; "
        f"DELETE FROM stock WHERE product_id IN {pids}; "
        "DELETE FROM products WHERE code LIKE 'E2EU-%'; "
        f"DELETE FROM brands WHERE name = '{BRAND}'; "
        "DELETE FROM budgets WHERE id = 'total'; "
        "UPDATE meta SET v = v + 1 WHERE k IN ('seq', 'cat_seq')"
    )


def sign_in(page, who, pw):
    """Signs in on the real login page. Waits out the local per-IP rate limit (20 per minute) if needed."""
    for attempt in range(3):
        page.goto(BASE + "/vk-admin", wait_until="load")
        page.wait_for_selector("#admin-id", timeout=20000)
        page.fill("#admin-id", who)
        page.fill("#admin-pw", pw)
        page.click("button[type=submit]")
        try:
            page.wait_for_url("**/vk-admin/home", timeout=15000)
            page.wait_for_selector("h1", timeout=20000)
            return True
        except Exception:
            msg = page.locator("p[role=alert]").text_content() if page.locator("p[role=alert]").count() else ""
            if msg and "Too many" in msg and attempt < 2:
                time.sleep(62)
                continue
            return False
    return False


def admin_browser(br, label, who, pw):
    ctx = context(br, viewport={"width": 1440, "height": 900})
    ctx.add_init_script(INIT)
    page = ctx.new_page()
    watch(page, label)
    return ctx, page, sign_in(page, who, pw)


def toast(page, text, timeout=15000):
    page.get_by_text(text).first.wait_for(timeout=timeout)


def nav_pages(page):
    hrefs = page.locator("aside nav[aria-label=Panel] a").evaluate_all("els => els.map(e => e.getAttribute('href'))")
    return [h.rsplit("/", 1)[-1] for h in hrefs]


# ---------------------------------------------------------------- admin flows


def team(page):
    page.goto(BASE + "/vk-admin/team", wait_until="load")
    for name, login, role in (("E2EU Staff", STAFF, "Staff"), ("E2EU Accounts", ACC, "Accounts")):
        page.get_by_role("button", name="Add login").first.click()
        dlg = page.locator("dialog[open]").last
        dlg.locator("button[aria-pressed]", has_text=role).click()
        dlg.get_by_placeholder("e.g. Ravi", exact=True).fill(name)
        dlg.get_by_placeholder("e.g. ravi@gmail.com", exact=True).fill(login)
        dlg.locator("label", has_text="Password").locator("input").fill(PW)
        dlg.get_by_role("button", name="Add login", exact=True).click()
        toast(page, f'Share "{login}"')
        page.locator("li", has_text=f"Login: {login}").first.wait_for(timeout=15000)
    rows = d1(f"SELECT login, role, active FROM users WHERE login IN ('{STAFF}', '{ACC}') ORDER BY role DESC")
    ok([(r["login"], r["role"], r["active"]) for r in rows] == [(STAFF, "staff", 1), (ACC, "accounts", 1)], f"Team logins: the staff and accounts logins are saved ({rows})")


def brand(page):
    page.goto(BASE + "/vk-admin/categories", wait_until="load")
    box = page.get_by_label("New brands")
    box.fill(BRAND)
    box.press("Enter")
    toast(page, f"{BRAND} added")
    ok(len(wait_rows(f"SELECT id FROM brands WHERE name = '{BRAND}'", 1)) == 1, "Categories & brands: the new brand is saved")


def add_product(page, p, photo, opening=None):
    page.goto(BASE + "/vk-admin/products", wait_until="load")
    page.get_by_role("button", name="Add product").first.click()
    dlg = page.locator("dialog[open]").last
    dlg.locator("input[type=file]").set_input_files(photo)
    dlg.locator("img[src^='/api/media/']").first.wait_for(timeout=20000)
    dlg.get_by_placeholder("e.g. Heritage Diver 41").fill(p["name"])
    dlg.locator("label", has_text="Product code").locator("input").fill(p["code"])
    dlg.locator("label", has_text="Brand").locator("select").select_option(label=BRAND)
    dlg.get_by_role("button", name=p["cat"], exact=True).click()
    for label, k in (("Wholesale", "wholesale"), ("Reseller", "reseller"), ("Normal", "regular")):
        dlg.locator("label").filter(has=page.get_by_text(label, exact=True)).locator("input").fill(str(p["prices"][k]))
    for wh, n in (opening or {}).items():
        dlg.locator("label").filter(has=page.get_by_text(wh, exact=True)).locator("input").fill(str(n))
    dlg.get_by_role("button", name="Add product", exact=True).click()
    toast(page, "Product added")
    rows = wait_rows(f"SELECT price_wholesale w, price_reseller r, price_regular n, photos FROM products WHERE code = '{p['code']}'", 1)
    pr = p["prices"]
    ok(bool(rows) and (rows[0]["w"], rows[0]["r"], rows[0]["n"]) == (pr["wholesale"], pr["reseller"], pr["regular"]) and "/api/media/" in rows[0]["photos"],
       f"Products: {p['name']} saved with 3 prices and an uploaded photo ({rows[:1]})")


def stock_row(page, name):
    return page.locator("li", has=page.get_by_role("button", name="Set count")).filter(has_text=name).first


def stock_change(page, name, action, fill, confirm, done_text):
    """Opens a Stock action for a product, fills it, reviews, confirms and waits for the toast."""
    page.goto(BASE + "/vk-admin/stock", wait_until="load")
    row = stock_row(page, name)
    row.wait_for(timeout=20000)
    row.get_by_role("button", name=action, exact=True).click()
    dlg = page.locator("dialog[open]").last
    dlg.get_by_role("button", name="Review").wait_for(timeout=10000)
    fill(dlg)
    dlg.get_by_role("button", name="Review").click()
    dlg.get_by_role("button", name=confirm).click()
    toast(page, done_text)


def stock(page):
    code, name = P1["code"], P1["name"]

    def add(d):
        d.locator("input[inputmode=numeric]").first.fill("5")

    if step("Stock: Add", lambda: stock_change(page, name, "Add", add, "Yes, add stock", "stock saved (5 total)") or True):
        ok(stock_of(code) == {"wh1": 5}, f"Stock: Add puts 5 in Warehouse 1 ({stock_of(code)})")

    def remove(d):
        d.locator("button[aria-pressed]", has_text="Damaged").click()

    if step("Stock: Remove", lambda: stock_change(page, name, "Remove", remove, "Yes, remove stock", "stock saved (4 total)") or True):
        mv = d1(f"SELECT m.qty, m.reason, m.note FROM stock_moves m JOIN products p ON p.id = m.product_id WHERE p.code = '{code}' AND m.reason = 'removed'")
        ok(stock_of(code) == {"wh1": 4} and len(mv) == 1 and mv[0]["qty"] == -1 and "Damaged" in mv[0]["note"], f"Stock: Remove takes 1 out with the reason ({stock_of(code)} {mv})")

    def move(d):
        d.locator("input[inputmode=numeric]").first.fill("2")

    if step("Stock: Move", lambda: stock_change(page, name, "Move", move, "Yes, move stock", "stock saved (4 total)") or True):
        ok(stock_of(code) == {"wh1": 2, "wh2": 2}, f"Stock: Move takes 2 from Warehouse 1 to Warehouse 2 ({stock_of(code)})")

    def set_count(d):
        for wh, n in (("Warehouse 1", 1), ("Warehouse 2", 2), ("Warehouse 3", 4)):
            d.locator(f"input[aria-label='{wh} count']").fill(str(n))

    if step("Stock: Set count", lambda: stock_change(page, name, "Set count", set_count, "Yes, save counts", "stock saved (7 total)") or True):
        ok(stock_of(code) == {"wh1": 1, "wh2": 2, "wh3": 4}, f"Stock: Set count saves the counted numbers ({stock_of(code)})")

    def zero(d):
        for wh in ("Warehouse 1", "Warehouse 2", "Warehouse 3"):
            d.locator(f"input[aria-label='{wh} count']").fill("0")

    if step("Stock: second product to 0", lambda: stock_change(page, P2["name"], "Set count", zero, "Yes, save counts", "is now sold out") or True):
        ok(stock_of(P2["code"]) == {}, f"Stock: the second product is at 0 in every warehouse ({stock_of(P2['code'])})")


def codes(page):
    page.goto(BASE + "/vk-admin/codes", wait_until="load")
    page.get_by_role("button", name="Show code").first.wait_for(timeout=20000)
    for _ in range(3):
        page.get_by_role("button", name="Show code").first.click()
    shown = [t.strip() for t in page.locator("span.font-display").all_text_contents()]
    db = {r["type"]: r["code"] for r in d1("SELECT type, code FROM access_codes")}
    got = dict(zip(["wholesale", "reseller", "regular"], shown))
    ok(got == db, f"Access codes: the page shows the three codes from D1 ({got})")
    return got


# ---------------------------------------------------------------- customers


def gate(page, code, name, mobile):
    page.goto(BASE + "/", wait_until="load")
    page.wait_for_selector("#code", timeout=20000)
    page.fill("#code", code)
    page.click("button[type=submit]")
    page.wait_for_selector("#name", timeout=15000)
    page.fill("#name", name)
    page.fill("#mobile", mobile)
    page.click("button[type=submit]")
    page.wait_for_url("**/catalogue**", timeout=20000)
    page.get_by_placeholder("Search name or code").wait_for(timeout=20000)


def card(page, name):
    search = page.get_by_placeholder("Search name or code")
    search.fill(name)
    c = page.locator("article", has_text=name).first
    c.wait_for(timeout=15000)
    return c


def keys_of(x):
    if isinstance(x, dict):
        out = set(x.keys())
        for v in x.values():
            out |= keys_of(v)
        return out
    if isinstance(x, list):
        out = set()
        for v in x:
            out |= keys_of(v)
        return out
    return set()


def customer(br, t, code):
    ctx = context(br, viewport={"width": 1440, "height": 900})
    ctx.add_init_script(INIT)
    page = ctx.new_page()
    watch(page, f"customer-{t}")
    gate(page, code, f"E2EU {t.title()}", MOB[t])
    c = card(page, P1["name"])
    # text_content, not inner_text: inner_text returns CSS-uppercased text.
    text = c.text_content() or ""
    want = rupees(P1["prices"][t])
    others = [rupees(v) for k, v in P1["prices"].items() if k != t]
    ok(want in text and not any(o in text for o in others), f"{t} customer sees {want} for {P1['name']} and no other price ({text[-40:]})")
    total = sum(stock_of(P1["code"]).values())
    ok(not re.search(rf"(?<![\d,]){total}(?![\d,])", text.replace(P1["code"], "")), f"{t} card does not show the stock count {total} ({text[-40:]})")
    c2 = card(page, P2["name"])
    ok("Sold out" in (c2.text_content() or ""), f"{t} customer sees Sold out on {P2['name']}")
    page.get_by_placeholder("Search name or code").fill("")
    time.sleep(0.5)
    body = page.locator("body").inner_text()
    # "In stock only" is the filter switch; what must never show is a number of watches in stock.
    hit = re.findall(r"(?i)\b\d+\s*(?:in stock|left|units?|pcs|pieces|available)\b|\b(?:stock|units?)\s*[:\-]?\s*\d+", body)
    ok(not hit, f"{t} catalogue page text has no stock counts {hit[:3]}")
    r = api(ctx.request, "GET", "/api/catalogue", origin=None)
    data = r.json or {}
    bad = keys_of(data) & {"stock", "qty", "allPrices", "prices", "total", "units"}
    ok(r.status == 200 and not bad, f"{t} /api/catalogue has no stock or other price keys ({r.status} {sorted(bad)})")
    prods = {p.get("code"): p for p in (data.get("catalogue") or {}).get("products", [])}
    p1, p2 = prods.get(P1["code"], {}), prods.get(P2["code"], {})
    ok(p1.get("price") == P1["prices"][t] and p1.get("soldOut") is False, f"{t} /api/catalogue: {P1['code']} price {p1.get('price')}, not sold out")
    ok(p2.get("soldOut") is True, f"{t} /api/catalogue: {P2['code']} is sold out")
    blob = json.dumps(p1)
    ok(not any(str(v) in blob for k, v in P1["prices"].items() if k != t), f"{t} /api/catalogue: the other tiers' prices are not in the product")
    return ctx, page


# ---------------------------------------------------------------- sales and money


def money_tab(page, tab):
    page.locator("button[aria-pressed]", has_text=re.compile(f"^{tab}")).first.click()


def balance(page, account):
    """Balance shown on Money Manager > Accounts for one account."""
    page.goto(BASE + "/vk-admin/money", wait_until="load")
    page.get_by_role("button", name="Add entry").first.wait_for(timeout=20000)
    money_tab(page, "Accounts")
    li = page.locator("li", has=page.get_by_role("button", name=f"Edit {account}")).first
    li.wait_for(timeout=10000)
    t = li.locator("span.text-base.font-extrabold").first.text_content() or ""
    return int(re.sub(r"[^\d-]", "", t.replace("−", "-")) or 0)


def db_balance(acc_id):
    return d1(
        "SELECT a.opening_balance"
        " + COALESCE((SELECT SUM(CASE kind WHEN 'income' THEN amount ELSE -amount END) FROM txns WHERE account_id = a.id), 0)"
        " + COALESCE((SELECT SUM(amount) FROM txns WHERE kind = 'transfer' AND to_account_id = a.id), 0) AS b"
        f" FROM accounts a WHERE a.id = '{acc_id}'"
    )[0]["b"]


def buyer_id():
    rows = d1(f"SELECT id FROM customers WHERE mobile = '{BUYER[1]}'")
    return rows[0]["id"] if rows else None


def last_sale():
    rows = d1(f"SELECT id, no, payment_status FROM sales WHERE customer_id = (SELECT id FROM customers WHERE mobile = '{BUYER[1]}') ORDER BY no DESC LIMIT 1")
    return rows[0] if rows else None


def record_sale(page, new_customer, paid, qty=1):
    page.goto(BASE + "/vk-admin/sales", wait_until="load")
    page.get_by_role("button", name="Record sale").first.click()
    dlg = page.locator("dialog[open]").last
    dlg.get_by_placeholder("Search watch, code or brand").fill("E2EU")
    if new_customer:
        dlg.get_by_role("button", name="New", exact=True).click()
        form = page.locator("dialog[open]").last
        form.get_by_placeholder("Full name").fill(BUYER[0])
        form.get_by_placeholder("10-digit number").fill(BUYER[1])
        form.locator("button[aria-pressed]", has_text="Wholesaler").click()
        form.get_by_role("button", name="Add customer").click()
        toast(page, f"{BUYER[0]} added")
    else:
        dlg.get_by_placeholder("Find customer by name or mobile").fill(BUYER[0])
        dlg.locator("button", has_text=BUYER[0]).first.click()
    dlg.locator("section[aria-label=Order]").get_by_text(BUYER[0]).first.wait_for(timeout=10000)
    dlg.get_by_role("button", name=f"Add {P1['name']}").click()
    for _ in range(qty - 1):
        dlg.locator("section[aria-label=Order]").get_by_role("button", name="One more").click()
    if paid:
        dlg.get_by_label("Paid by").select_option(value="pm-cash")
    else:
        dlg.locator("button[aria-pressed]", has_text="Not paid").click()
    before = (last_sale() or {}).get("no")
    dlg.get_by_role("button", name="Save sale").click()
    toast(page, re.compile(r"Sale #\d+ saved"))
    return wait_until(lambda: (s := last_sale()) and s["no"] != before and s)


def open_sale(page, no):
    page.goto(BASE + "/vk-admin/sales", wait_until="load")
    page.locator("button", has_text=f"#{no}").first.click()
    dlg = page.locator("dialog[open]").last
    dlg.get_by_role("button", name="Record return").wait_for(timeout=10000)
    return dlg


def record_return(page, no, done):
    dlg = open_sale(page, no)
    dlg.get_by_role("button", name="Record return").click()
    dlg = page.locator("dialog[open]").last
    dlg.get_by_text("What came back?").wait_for(timeout=10000)
    dlg.locator("input[inputmode=numeric]").first.fill("1")
    dlg.get_by_role("button", name="Save return").click()
    toast(page, done)


def sales(page):
    cash0 = step("read Cash balance", lambda: balance(page, "Cash in hand"))
    s1 = step("Sales: Paid sale with a new customer", lambda: record_sale(page, True, True))
    total = P1["prices"]["wholesale"]
    if s1:
        ok(len(d1(f"SELECT id FROM customers WHERE mobile = '{BUYER[1]}'")) == 1, "Sales: the new customer made from Sales is saved once")
        t = d1(f"SELECT amount, account_id, source FROM txns WHERE sale_id = '{s1['id']}'")
        ok(s1["payment_status"] == "paid" and len(t) == 1 and t[0]["amount"] == total and t[0]["account_id"] == "acc-cash", f"Paid sale #{s1['no']}: exactly one Sale entry of {rupees(total)} in Cash ({t})")
        cash1 = step("read Cash balance", lambda: balance(page, "Cash in hand"))
        ok(cash0 is not None and cash1 == cash0 + total, f"Money Manager Accounts: Cash in hand rises by the sale total ({cash0} -> {cash1})")
        money_tab(page, "Records")
        shown = page.get_by_text(f"Sale #{s1['no']} · {BUYER[0]}").count()
        ok(shown >= 1, f"Money Manager Records shows the Sale entry for #{s1['no']}")

    u1 = step("Sales: Not paid sale", lambda: record_sale(page, False, False))
    if u1:
        ok(u1["payment_status"] == "unpaid" and not d1(f"SELECT id FROM txns WHERE sale_id = '{u1['id']}'"), f"Not paid sale #{u1['no']}: no money entry")

        def mark():
            page.goto(BASE + "/vk-admin/sales", wait_until="load")
            page.locator("button", has_text=f"#{u1['no']}").first.click()
            dlg = page.locator("dialog[open]").last
            dlg.get_by_label("Paid by").select_option(value="pm-cash")
            dlg.get_by_role("button", name="Mark as paid").click()
            page.get_by_role("button", name="Yes, mark as paid").click()
            toast(page, f"Sale #{u1['no']} marked as paid")
            return True

        if step("Sales: Mark as paid", mark):
            t = wait_rows(f"SELECT amount FROM txns WHERE sale_id = '{u1['id']}'", 1)
            ok(len(t) == 1 and t[0]["amount"] == total, f"Mark as paid: one Sale entry of {rupees(total)} ({t})")
            page.reload(wait_until="load")
            page.wait_for_selector("h1", timeout=20000)
            time.sleep(1)
            t = d1(f"SELECT amount FROM txns WHERE sale_id = '{u1['id']}'")
            ok(len(t) == 1, f"Mark as paid: still one entry after reload ({len(t)})")

    if s1 and step("Returns: return of the paid sale", lambda: record_return(page, s1["no"], "refund recorded") or True):
        r = wait_rows(f"SELECT id FROM returns WHERE sale_id = '{s1['id']}'", 1)
        t = d1(f"SELECT amount, account_id FROM txns WHERE source = 'refund' AND return_id = '{r[0]['id']}'") if r else []
        ok(len(r) == 1 and len(t) == 1 and t[0]["amount"] == total and t[0]["account_id"] == "acc-cash", f"Return of paid sale #{s1['no']}: one refund entry ({t})")

    u2 = step("Sales: Not paid sale of 2", lambda: record_sale(page, False, False, qty=2))
    if u2:
        dlg = step("open the unpaid sale", lambda: open_sale(page, u2["no"]))
        due0 = dlg.inner_text() if dlg else ""
        ok(f"Not paid · {rupees(2 * total)} due" in due0, f"Not paid sale #{u2['no']} shows {rupees(2 * total)} due")
        if step("Returns: return of the unpaid sale", lambda: record_return(page, u2["no"], "Stock added back") or True):
            r = wait_rows(f"SELECT id FROM returns WHERE sale_id = '{u2['id']}'", 1)
            t = d1(f"SELECT id FROM txns WHERE return_id = '{r[0]['id']}' OR sale_id = '{u2['id']}'") if r else ["x"]
            ok(len(r) == 1 and not t, f"Return of unpaid sale #{u2['no']}: no money entry ({t})")
            dlg = step("reopen the unpaid sale", lambda: open_sale(page, u2["no"]))
            due1 = dlg.inner_text() if dlg else ""
            ok(f"Not paid · {rupees(total)} due" in due1, f"after the return the amount due drops to {rupees(total)}")
    ok(stock_of(P1["code"]) and sum(stock_of(P1["code"]).values()) == 5, f"stock after 4 sold and 2 returned is 5 ({stock_of(P1['code'])})")
    if cash0 is not None:
        cash2 = step("read Cash balance", lambda: balance(page, "Cash in hand"))
        ok(cash2 == cash0 + total and cash2 == db_balance("acc-cash"), f"Cash in hand = before + one sale (paid + marked paid - refund) ({cash0} -> {cash2})")


def entry(page, kind, amount, note, category=None, to=None, date=None, repeat=False):
    page.goto(BASE + "/vk-admin/money", wait_until="load")
    page.get_by_role("button", name="Add entry").first.click()
    dlg = page.locator("dialog[open]").last
    dlg.locator("button[aria-pressed]", has_text={"expense": "Expense", "income": "Income", "transfer": "Transfer"}[kind]).first.click()
    dlg.locator("input[inputmode=numeric]").first.fill(str(amount))
    if date:
        dlg.locator("input[type=date]").fill(date)
    if to:
        dlg.locator("label", has_text="To account").locator("select").select_option(value=to)
    if category:
        dlg.locator("button[role=radio]", has_text=category).click()
    dlg.locator("textarea").fill(note)
    if repeat:
        dlg.locator("button[role=switch]", has_text="Repeat this entry").click()
    dlg.get_by_role("button", name="Save", exact=True).click()
    toast(page, "Repeating entry set up" if repeat else "Entry saved")
    return True


def run_cron(ctx):
    for path in ("/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*", "/cdn-cgi/handler/scheduled?cron=*/15+*+*+*+*"):
        if api(ctx, "GET", path, origin=None).status == 200:
            return True
    return False


def money(page, p):
    cash0, bank0 = db_balance("acc-cash"), db_balance("acc-bank")
    if step("Money: expense", lambda: entry(page, "expense", 250, "E2EU expense", category="Transport")):
        t = wait_rows("SELECT amount, kind, account_id FROM txns WHERE note = 'E2EU expense'", 1)
        ok([(x["amount"], x["kind"], x["account_id"]) for x in t] == [(250, "expense", "acc-cash")], f"Money: the expense is saved ({t})")
    if step("Money: income", lambda: entry(page, "income", 900, "E2EU income", category="Other income")):
        t = wait_rows("SELECT amount, kind, account_id FROM txns WHERE note = 'E2EU income'", 1)
        ok([(x["amount"], x["kind"], x["account_id"]) for x in t] == [(900, "income", "acc-cash")], f"Money: the income is saved ({t})")
    if step("Money: transfer", lambda: entry(page, "transfer", 400, "E2EU transfer", to="acc-bank")):
        t = wait_rows("SELECT amount, kind, account_id, to_account_id FROM txns WHERE note = 'E2EU transfer'", 1)
        ok([(x["amount"], x["kind"], x["account_id"], x["to_account_id"]) for x in t] == [(400, "transfer", "acc-cash", "acc-bank")], f"Money: the transfer is saved ({t})")
    cash1 = step("read Cash balance", lambda: balance(page, "Cash in hand"))
    bank1 = step("read Bank balance", lambda: balance(page, "Bank account"))
    ok(cash1 == cash0 - 250 + 900 - 400 and bank1 == bank0 + 400, f"Money Manager Accounts: Cash {cash0} -> {cash1}, Bank {bank0} -> {bank1}")

    def budget():
        page.goto(BASE + "/vk-admin/money", wait_until="load")
        page.get_by_role("button", name="Add entry").first.wait_for(timeout=20000)
        money_tab(page, "Budget")
        page.get_by_role("button", name="Set budget").first.click()
        dlg = page.locator("dialog[open]").last
        dlg.locator("input[inputmode=numeric]").fill("50000")
        dlg.get_by_role("button", name="Save", exact=True).click()
        toast(page, "Budget saved")
        return True

    if step("Money: budget", budget):
        b = d1("SELECT amount FROM budgets WHERE id = 'total'")
        ok(b and b[0]["amount"] == 50000, f"Money: the monthly budget is saved ({b})")

    tomorrow = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
    if step("Money: repeating entry", lambda: entry(page, "expense", 1200, "E2EU rent", category="Rent", date=tomorrow, repeat=True)):
        rec = wait_rows("SELECT id, next_at FROM recurring WHERE note = 'E2EU rent'", 1)
        if ok(len(rec) == 1, "Money: the repeating entry is saved"):
            rid = rec[0]["id"]
            ok(not d1(f"SELECT id FROM txns WHERE recurring_id = '{rid}'"), "Money: a repeat that starts tomorrow posts nothing today")
            now = int(time.time() * 1000)
            d1(f"UPDATE recurring SET next_at = {now - 60000} WHERE id = '{rid}'")
            rc = request_context(p)
            ran = run_cron(rc) and run_cron(rc)
            ok(ran, "the local cron ran twice")
            t = wait_rows(f"SELECT amount FROM txns WHERE recurring_id = '{rid}'", 1)
            nxt = d1(f"SELECT next_at FROM recurring WHERE id = '{rid}'")[0]["next_at"]
            ok(len(t) == 1 and t[0]["amount"] == 1200 and nxt > now, f"cron twice on a due repeat: one entry, next date moved on ({len(t)} entries)")
            rc.dispose()


# ---------------------------------------------------------------- settings, security


def settings(page, cust_page):
    page.goto(BASE + "/vk-admin/settings", wait_until="load")
    page.get_by_role("button", name="Save contact details").wait_for(timeout=20000)
    page.locator("label", has_text="Phone number").first.locator("input").fill(NEW_PHONE)
    page.locator("label", has_text="WhatsApp link").first.locator("input").fill(NEW_WA)
    page.get_by_role("button", name="Save contact details").click()
    toast(page, "Contact details saved")
    s = {r["k"]: r["v"] for r in d1("SELECT k, v FROM settings")}
    ok(s.get("phone") == NEW_PHONE and s.get("whatsappUrl") == NEW_WA, "Settings: new phone and WhatsApp link saved")

    seen = []

    def footer():
        cust_page.reload(wait_until="load")
        cust_page.get_by_placeholder("Search name or code").wait_for(timeout=20000)
        time.sleep(1)
        tel = cust_page.locator("footer a[href^='tel:']").first
        wa = cust_page.locator("footer a", has_text="WhatsApp").first
        seen.append((tel.get_attribute("href"), wa.get_attribute("href")))
        return NEW_PHONE in (seen[-1][0] or "") and seen[-1][1] == NEW_WA and (tel, wa)

    # One reload is enough: the catalogue answer carries the current details.
    got = wait_until(footer, tries=1)
    ok(bool(got), f"customer footer shows the new phone and WhatsApp link after one reload ({seen[-1:]})")
    if got:
        ok("98765" in (got[0].text_content() or "").replace(" ", ""), f"customer footer phone text ({got[0].text_content()})")


def security(p, br, sa_ctx):
    rc = request_context(p)
    for slug in PAGES["super"]:
        ok(api(rc, "GET", f"/vk-admin/{slug}", origin=None).status == 404, f"/vk-admin/{slug} is 404 without a session")
    ok(api(rc, "GET", "/vk-admin", origin=None).status == 200, "/vk-admin (sign-in page) is 200")
    rc.dispose()
    fresh = context(br)
    pg = fresh.new_page()
    r = pg.goto(BASE + "/vk-admin/money", wait_until="load")
    ok(r.status == 404, f"a fresh browser gets 404 on /vk-admin/money ({r.status})")
    fresh.close()

    ok(act(sa_ctx.request, "team.create", {"name": "E2EU Lock", "login": LOCK, "role": "staff", "password": PW}).status == 200, "throwaway login made")
    lc = context(br, viewport={"width": 1440, "height": 900})
    pg = lc.new_page()
    pg.goto(BASE + "/vk-admin", wait_until="load")
    pg.wait_for_selector("#admin-id", timeout=20000)
    pg.fill("#admin-id", LOCK)
    msgs = []
    for i in range(6):
        pg.fill("#admin-pw", f"wrong-pass-{i}" if i < 5 else PW)
        pg.click("button[type=submit]")
        pg.wait_for_selector("p[role=alert]", timeout=15000)
        msgs.append((pg.locator("p[role=alert]").text_content() or "").strip())
    ok(all(m == "Wrong login ID or password." for m in msgs[:4]), f"wrong passwords 1-4 say 'Wrong login ID or password.' ({msgs[:4]})")
    ok("Too many tries" in msgs[4], f"the 5th wrong password locks the login ({msgs[4]})")
    ok("Too many tries" in msgs[5] and "/vk-admin/home" not in pg.url, f"while locked even the right password is refused ({msgs[5]})")
    lc.close()
    d1("DELETE FROM auth_failures")
    uid = d1(f"SELECT id FROM users WHERE login = '{LOCK}'")
    if uid:
        act(sa_ctx.request, "team.delete", {"id": uid[0]["id"]})


def held_route(page, pattern):
    """Holds every request matching pattern until release() is called; later ones pass straight through."""
    held, state = [], {"hold": True}

    def handler(route):
        if state["hold"]:
            held.append(route)
        else:
            route.continue_()

    page.route(pattern, handler)

    def release():
        state["hold"] = False
        for r in held:
            r.continue_()

    return held, release


def state_check(page, label, sel, name, timeout=8000):
    """Waits for a loading or error state, then checks it at 360 px: no sideways scroll, screenshot."""
    page.locator(sel).first.wait_for(timeout=timeout)
    over = overflow(page)
    ok(over <= 1, f"{label} at 360 px: no sideways scroll ({over})")
    page.screenshot(path=os.path.join(OUT, f"state-{name}-360.png"))


def admin_loading(sa_ctx):
    """While the first sync is pending the panel shows a loading state; a failed first sync shows Try again."""
    pg = sa_ctx.new_page()
    pg.set_viewport_size({"width": 360, "height": 780})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "status of 500" not in m.text and "401" not in m.text and errs.append(m.text))
    held, release = held_route(pg, "**/api/admin/sync*")
    pg.goto(BASE + "/vk-admin/products", wait_until="load")
    state_check(pg, "admin loading state", "[role=status]:has-text('Loading your data')", "admin-loading")
    ok(pg.locator("h1").count() == 0 and len(held) >= 1, f"the page waits for the first sync ({len(held)} held)")
    release()
    pg.locator("h1", has_text="Products").first.wait_for(timeout=20000)
    ok(pg.locator("[role=status]:has-text('Loading your data')").count() == 0, "the Products page replaces the loading state")
    pg.unroute("**/api/admin/sync*")

    pg.route("**/api/admin/sync*", lambda route: route.fulfill(status=500, content_type="application/json", body='{"error":"test"}'))
    pg.goto(BASE + "/vk-admin/products", wait_until="load")
    state_check(pg, "admin load error", "text=Couldn't load your data", "admin-error")
    ok(pg.get_by_role("button", name="Try again").count() == 1, "the load error has a Try again button")
    pg.unroute("**/api/admin/sync*")
    pg.get_by_role("button", name="Try again").click()
    pg.locator("h1", has_text="Products").first.wait_for(timeout=20000)
    ok(True, "Try again loads the Products page")
    ok(not errs, f"no other console errors in the loading checks {errs[:2]}")
    pg.close()


def catalogue_loading(cust_ctx):
    """Catalogue: skeleton cards while the first load is pending; a failed load shows Try again."""
    pg = cust_ctx.new_page()
    pg.set_viewport_size({"width": 360, "height": 780})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and "status of 500" not in m.text and "401" not in m.text and errs.append(m.text))
    held, release = held_route(pg, "**/api/catalogue*")
    pg.goto(BASE + "/catalogue", wait_until="load")
    state_check(pg, "catalogue loading skeletons", "main .aspect-square.animate-pulse", "catalogue-loading")
    ok(pg.locator("article", has_text=P1["name"]).count() == 0 and len(held) >= 1, f"the catalogue waits for its first load ({len(held)} held)")
    release()
    pg.locator("article", has_text=P1["name"]).first.wait_for(timeout=20000)
    ok(pg.locator("main .aspect-square.animate-pulse").count() == 0, "product cards replace the skeletons")
    pg.unroute("**/api/catalogue*")

    pg.route("**/api/catalogue*", lambda route: route.fulfill(status=500, content_type="application/json", body='{"error":"test"}'))
    pg.goto(BASE + "/catalogue", wait_until="load")
    state_check(pg, "catalogue load error", "text=Couldn't load the watches", "catalogue-error")
    ok(pg.locator("main .aspect-square.animate-pulse").count() == 0, "the error card replaces the skeletons")
    pg.unroute("**/api/catalogue*")
    pg.get_by_role("button", name="Try again").click()
    pg.locator("article", has_text=P1["name"]).first.wait_for(timeout=20000)
    ok(True, "Try again loads the watches")
    ok(not errs, f"no other console errors in the catalogue loading checks {errs[:2]}")
    pg.close()


def cookie_flags(ctx, name, label):
    c = [x for x in ctx.cookies(BASE) if x["name"] == name]
    ok(len(c) == 1 and c[0]["httpOnly"] and c[0]["secure"] and c[0]["sameSite"] == "Lax" and c[0]["path"] == "/" and c[0]["expires"] == -1,
       f"{label} cookie {name}: HttpOnly, Secure, SameSite=Lax, Path=/, ends with the browser ({c[:1]})")


# ---------------------------------------------------------------- layout sweep


def sweep(page, label, paths):
    for w, h in WIDTHS:
        page.set_viewport_size({"width": w, "height": h})
        for path in paths:
            slug = path.strip("/").replace("/", "-") or "access"
            try:
                page.goto(BASE + path, wait_until="load")
                page.wait_for_selector("h1, input[type=search], #code", timeout=20000)
                time.sleep(0.4)
            except Exception as e:  # noqa: BLE001
                ok(False, f"{label} {path} at {w} px loads ({str(e).splitlines()[0][:120]})")
                continue
            over = overflow(page)
            ok(over <= 1, f"{label} {path} at {w} px: no sideways scroll ({over})")
            page.screenshot(path=os.path.join(OUT, f"{label}-{slug}-{w}.png"))
            if path == "/vk-admin/sales" and w < 1000:
                page.get_by_role("button", name="Record sale").first.click()
                page.locator("dialog[open]").last.get_by_placeholder("Search watch, code or brand").wait_for(timeout=10000)
                time.sleep(0.3)
                ok(overflow(page) <= 1, f"{label} Record sale window at {w} px: no sideways scroll ({overflow(page)})")
                page.screenshot(path=os.path.join(OUT, f"{label}-record-sale-{w}.png"))
                page.keyboard.press("Escape")
    page.set_viewport_size({"width": 1440, "height": 900})


# ---------------------------------------------------------------- main


def main():
    os.makedirs(OUT, exist_ok=True)
    setup()
    original = {r["k"]: r["v"] for r in d1("SELECT k, v FROM settings")}
    photo1 = make_photo("vk-e2eu-1.png", (22, 22, 22))
    photo2 = make_photo("vk-e2eu-2.jpg", (111, 168, 255))
    with sync_playwright() as p:
        br = browser(p)

        sa_ctx, sa, signed = admin_browser(br, "super", SUPER, INITIAL)
        ok(signed, "Super Admin first sign-in with the initial secret")
        ok((d1("SELECT pass_hash FROM users WHERE id = 'super'")[0]["pass_hash"] or "").startswith("pbkdf2-sha256$"), "the first sign-in stores a password hash")
        ok(set(nav_pages(sa)) == set(PAGES["super"]), f"Super Admin menu has every page ({nav_pages(sa)})")
        cookie_flags(sa_ctx, "__Host-vk_a", "admin")
        step("Team: add logins", lambda: team(sa) or True)

        st_ctx, st, signed = admin_browser(br, "staff", STAFF, PW)
        ok(signed, "staff signs in")
        ok(set(nav_pages(st)) == set(PAGES["staff"]), f"staff menu shows only staff pages ({nav_pages(st)})")
        ac_ctx, ac, signed = admin_browser(br, "accounts", ACC, PW)
        ok(signed, "accounts signs in")
        ok(set(nav_pages(ac)) == set(PAGES["accounts"]), f"accounts menu shows only accounts pages ({nav_pages(ac)})")

        line = {"id": str(uuid.uuid4()), "customerId": "x", "customerType": "regular", "lines": [{"productId": "x", "qty": 1, "rate": None}], "status": "unpaid"}
        ok(act(st_ctx.request, "sale.create", line).status == 403, "staff cookie: sale.create -> 403")
        ok(act(ac_ctx.request, "product.save", {"name": "No Way", "code": "NOWAY"}).status == 403, "accounts cookie: product.save -> 403")
        r = api(st_ctx.request, "GET", "/api/admin/sync", origin=None)
        rows = (r.json or {}).get("rows", {})
        ok(r.status == 200 and not rows.get("sales") and not rows.get("txns") and not rows.get("customers") and "products" in rows, f"staff sync has products but no sales, money or customers ({sorted(rows)})")

        step("Categories & brands: add a brand", lambda: brand(st) or True)
        step("Products: first product", lambda: add_product(st, P1, photo1) or True)
        step("Products: second product", lambda: add_product(st, P2, photo2, {"Warehouse 1": 3}) or True)
        ok(stock_of(P2["code"]) == {"wh1": 3}, f"the second product starts with its opening stock ({stock_of(P2['code'])})")
        stock(st)

        got = step("Access codes", lambda: codes(sa)) or {}
        custs = {}
        for t in ("wholesale", "reseller", "regular"):
            if got.get(t):
                custs[t] = step(f"{t} customer", lambda t=t: customer(br, t, got[t]))
        if custs.get("regular"):
            cookie_flags(custs["regular"][0], "__Host-vk_c", "customer")

        sales(ac)
        money(ac, p)

        # The same mobile entering twice is one customer.
        reg = custs.get("regular")
        if reg:
            def again():
                reg[1].get_by_role("button", name="Log out").first.click()
                reg[1].wait_for_url(BASE + "/", timeout=15000)
                gate(reg[1], got["regular"], "E2EU Regular", MOB["regular"])
                return True

            if step("customer enters a second time", again):
                c = d1(f"SELECT COUNT(*) AS n, MAX(visits) AS v FROM customers WHERE mobile = '{MOB['regular']}'")[0]
                ok(c["n"] == 1 and c["v"] == 2, f"same mobile twice: one customer with 2 visits ({c})")
                sa.goto(BASE + "/vk-admin/customers", wait_until="load")
                sa.get_by_placeholder(re.compile("Search")).first.fill(MOB["regular"])
                time.sleep(0.5)
                ok(sa.get_by_text("E2EU Regular").count() >= 1, "the Customers page lists that customer")
            step("Settings: contact details", lambda: settings(sa, reg[1]) or True)

        security(p, br, sa_ctx)
        step("Admin loading and error states", lambda: admin_loading(sa_ctx) or True)
        if reg:
            step("Catalogue loading and error states", lambda: catalogue_loading(reg[0]) or True)

        # Every page at 1440, 390 and 360 px.
        sweep(sa, "super", [f"/vk-admin/{s}" for s in PAGES["super"]])
        sweep(st, "staff", [f"/vk-admin/{s}" for s in PAGES["staff"]])
        sweep(ac, "accounts", [f"/vk-admin/{s}" for s in PAGES["accounts"]])
        if reg:
            sweep(reg[1], "customer", ["/catalogue"])
        pub = context(br, viewport={"width": 1440, "height": 900})
        pub.add_init_script(INIT)
        pp = pub.new_page()
        watch(pp, "public")
        sweep(pp, "public", ["/", "/vk-admin"])

        # Put the contact details back.
        act(sa_ctx.request, "settings.save", {"phone": original.get("phone"), "whatsappUrl": original.get("whatsappUrl"), "whatsappNumber": original.get("whatsappNumber")})
        br.close()

    ok(not ERRORS, f"no console errors or page errors ({len(ERRORS)}) {ERRORS[:5]}")
    finish()


if __name__ == "__main__":
    main()
