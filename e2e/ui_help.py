"""Stage 6: help videos, "How this page works", the first-run guide and the customer guide.

    python e2e/ui_help.py https://localhost:8787

For the Super Admin, a staff login and an accounts login (made through the API):
  - signs in through the login page; the first-run guide opens by itself; clicks Next through
    every chapter (one per page plus Change password, Forgot password and Help) and checks it
    does not open again;
  - opens /vk-admin/help, starts every video and steps through every step of each;
  - opens "How this page works" on every page in the role's menu (and on each Money Manager tab,
    checking the tab's own video and steps show) and steps once through its video;
  - checks no page text contains demo leftovers (demo1234, VKW-, Reset demo).
Signed out, at 1440, 390 and 360 px: /vk-admin -> Forgot password? -> How it works shows the
Forgot password video (stepped through) and its steps, with no sideways scroll.
As a customer: enters with a code, opens "How it works" in the catalogue and steps through it.
Records console errors, page errors and failed tutorial images; all must be zero.
Also checks that no text file under src/ and no replay step has double-encoded UTF-8 (mojibake).

Works on any local database: it resets the Super Admin to the first-login secret and reuses or
re-creates its own logins.
"""
import os
import re
import time

from lib import BASE, ROOT, api, browser, context, d1, dev_var, finish, ok, request_context, sync_playwright

SUPER = "vkwatches8@gmail.com"
INITIAL = dev_var("SUPER_ADMIN_INITIAL_PASSWORD")
PW = "E2e-Help-Pass-1"
STAFF = "e2e-help-staff@example.com"
ACCOUNTS = "e2e.help.accounts"
MOBILE = "9123400009"
LEFTOVERS = ["demo1234", "VKW-", "Reset demo"]

PAGES = {
    "super": ["home", "online", "codes", "team", "history", "settings", "help", "sales", "customers", "returns", "money", "payment-modes", "products", "stock", "warehouses", "categories"],
    "staff": ["home", "help", "products", "stock", "warehouses", "categories"],
    "accounts": ["home", "help", "sales", "customers", "returns", "money", "payment-modes"],
}
# HELP_ORDER in src/components/admin/help.ts
ORDER = {
    "super": ["home", "customers", "sales", "returns", "money", "payment-modes", "online", "codes", "team", "history", "settings", "products", "stock", "warehouses", "categories", "password", "forgot", "help"],
    "staff": ["home", "products", "stock", "warehouses", "categories", "password", "forgot", "help"],
    "accounts": ["home", "sales", "customers", "returns", "money", "payment-modes", "password", "forgot", "help"],
}
TITLES = {
    "home": "Home", "online": "Who's online", "codes": "Access codes", "team": "Team logins", "history": "Login history",
    "settings": "Settings", "help": "Help", "sales": "Sales", "customers": "Customers", "returns": "Goods returns",
    "money": "Money Manager", "payment-modes": "Payment modes", "products": "Products", "stock": "Stock",
    "warehouses": "Warehouses", "categories": "Categories & brands", "password": "Change password", "forgot": "Forgot password",
}
MONEY_TABS = [("Records", "money-records"), ("Stats", "money-stats"), ("Accounts", "money-accounts"), ("Budget", "money-budget"), ("Repeat", "money-repeat")]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
CAPTION = re.compile(r"^\s*(\d+)/(\d+)")
# UTF-8 read as Windows-1252 and saved again: U+00C2 U+00B7 for a middle dot, U+00C3 U+00A2 ... for a bullet.
MOJIBAKE = re.compile("[\u00c2\u00c3][\u0080-\u00bf\u0152-\u0192\u02c6-\u02dc\u2013-\u2122]")
TEXT_FILES = (".ts", ".tsx", ".js", ".mjs", ".css", ".json", ".md")
GARBLED = []  # replay steps whose text had MOJIBAKE (checked once at the end)


def act(ctx, type_, input_=None):
    return api(ctx, "POST", "/api/admin/action", {"type": type_, "input": input_ or {}})


def login_api(p, who, pw):
    for _ in range(3):
        c = request_context(p)
        r = api(c, "POST", "/api/auth/login", {"login": who, "password": pw})
        if r.status == 429:
            time.sleep(62)
            continue
        return c, r
    return c, r


def ensure_login(sa, name, login, role):
    r = act(sa, "team.create", {"name": name, "login": login, "role": role, "password": PW})
    if r.status == 200:
        return True
    rows = d1(f"SELECT id FROM users WHERE login = '{login}'")
    if not rows:
        return False
    uid = rows[0]["id"]
    act(sa, "team.update", {"id": uid, "name": name, "login": login, "role": role, "active": True})
    return act(sa, "team.password", {"id": uid, "password": PW, "logout": True}).status == 200


class Watch:
    """Collects console errors, page errors and failed tutorial/brand images for one page."""

    def __init__(self, page, label):
        self.errors = []
        self.label = label
        page.on("pageerror", lambda e: self.errors.append(f"pageerror: {e}"))
        # The sign-in page asks /api/auth/me first; its 401 is expected.
        page.on("console", lambda m: m.type == "error" and "401" not in m.text and self.errors.append(f"console: {m.text}"))
        page.on("response", self._response)

    def _response(self, r):
        url = r.url
        if "/demo/" in url or url.endswith(".webp") and "/tutorial/" in url:
            self.errors.append(f"old demo asset requested: {url}")
        elif ("/tutorial/" in url or "/brand/" in url) and r.status >= 400:
            self.errors.append(f"{r.status} {url}")


def no_leftovers(page, where):
    text = page.locator("body").inner_text()
    found = [w for w in LEFTOVERS if w in text]
    ok(not found, f"{where}: no demo leftovers in the page text {found}")


def caption(root):
    m = CAPTION.match(root.locator("p[aria-live=polite]").first.text_content() or "")
    return (int(m.group(1)), int(m.group(2))) if m else (0, 0)


def step_through(root, all_steps=True):
    """Starts the video, then steps forward (all steps, or one). Returns (reached, total)."""
    screen = root.get_by_role("img", name=re.compile(r"walkthrough$")).first
    screen.scroll_into_view_if_needed()
    screen.click()
    time.sleep(0.25)
    k, n = caption(root)
    garbled(root)
    nxt = root.get_by_role("button", name="Next step")
    for _ in range(max(0, (n - k) if all_steps else min(1, n - k))):
        nxt.click()
        garbled(root)
    return caption(root)


def garbled(root):
    """Notes a replay step whose text has double-encoded characters."""
    text = root.inner_text()
    if MOJIBAKE.search(text):
        GARBLED.append(f"{root.get_by_role('img', name=re.compile(r'walkthrough$')).first.get_attribute('aria-label')}: "
                       f"{MOJIBAKE.search(text).group(0)!r} in {text[:80]!r}")


def source_encoding():
    """Every text file under src/ is UTF-8 without double-encoded characters."""
    bad = []
    for folder, _, files in os.walk(os.path.join(ROOT, "src")):
        for name in files:
            if not name.endswith(TEXT_FILES):
                continue
            path = os.path.join(folder, name)
            rel = os.path.relpath(path, ROOT)
            try:
                with open(path, encoding="utf-8") as fh:
                    lines = fh.read().splitlines()
            except UnicodeDecodeError:
                bad.append(f"{rel}: not UTF-8")
                continue
            bad += [f"{rel}:{i}" for i, line in enumerate(lines, 1) if MOJIBAKE.search(line)]
    ok(not bad, f"no double-encoded UTF-8 characters in any text file under src/ {bad[:5]}")


def players(scope):
    """Root element of every walkthrough player inside scope."""
    screens = scope.get_by_role("img", name=re.compile(r"walkthrough$"))
    return [screens.nth(i).locator("xpath=..") for i in range(screens.count())]


def images_loaded(page, where):
    bad = page.evaluate(
        "() => [...document.querySelectorAll('img')].filter(i => i.src.includes('/tutorial/') && !(i.complete && i.naturalWidth > 0)).map(i => i.src)"
    )
    ok(not bad, f"{where}: every tutorial drawing loads {bad[:3]}")


def sign_in(page, who, pw):
    page.goto(BASE + "/vk-admin", wait_until="load")
    page.wait_for_selector("#admin-id", timeout=20000)
    page.fill("#admin-id", who)
    page.fill("#admin-pw", pw)
    page.click("button[type=submit]")
    page.wait_for_url("**/vk-admin/home", timeout=20000)


def guide(page, role):
    dlg = page.locator("dialog[aria-label='How to use']")
    try:
        dlg.locator("h2").first.wait_for(timeout=15000)
    except Exception:
        ok(False, f"{role}: the first-run guide opens by itself")
        return
    ok(True, f"{role}: the first-run guide opens by itself")
    want = ORDER[role]
    seen = []
    for i in range(len(want)):
        head = dlg.locator("p", has_text="How to use").first.text_content() or ""
        seen.append((dlg.locator("h2").first.text_content() or "").strip())
        if not ok(f"{i + 1} of {len(want)}" in head, f"{role} guide: chapter {i + 1} of {len(want)} ({head})"):
            break
        ok(len(players(dlg)) == 1, f"{role} guide: chapter '{seen[-1]}' has a video")
        if i < len(want) - 1:
            dlg.locator("button", has_text="Next:").click()
        else:
            dlg.locator("button", has_text="Start using").click()
    ok(seen == [TITLES[k] for k in want], f"{role} guide: chapters follow the help order ({seen})")
    time.sleep(0.4)
    ok(page.locator("dialog[aria-label='How to use'][open]").count() == 0, f"{role}: the guide closes after the last chapter")
    page.reload(wait_until="load")
    page.wait_for_selector("h1", timeout=20000)
    time.sleep(1)
    ok(page.locator("dialog[aria-label='How to use'][open]").count() == 0, f"{role}: the guide does not open again after it was seen")


def help_page(page, role):
    page.goto(BASE + "/vk-admin/help", wait_until="load")
    page.wait_for_selector("#help-home", timeout=20000)
    order = ORDER[role]
    for k in ("help", "password", "forgot"):
        ok(page.locator(f"#help-{k}").count() == 1, f"{role} Help page lists '{TITLES[k]}'")
    money_tabs = 5 if "money" in order else 0
    for _, key in MONEY_TABS:
        if money_tabs:
            ok(page.locator(f"#help-{key}").count() == 1, f"{role} Help page has the {key} video")
    roots = players(page)
    want = len(order) + money_tabs + 1  # + the customer guide
    ok(len(roots) == want, f"{role} Help page has {want} videos ({len(roots)})")
    for root in roots:
        title = root.get_by_role("img", name=re.compile(r"walkthrough$")).first.get_attribute("aria-label")
        got, n = step_through(root)
        ok(n > 1 and got == n, f"{role} Help: '{title}' plays and steps through all {n} steps ({got}/{n})")
    opens = page.locator("a", has_text=re.compile(r"^Open ")).all_inner_texts()
    ok(not any("Change password" in t or "Forgot password" in t or t.strip() == "Open Help" for t in opens),
       f"{role} Help: no Open link for Change password, Forgot password or Help itself")
    images_loaded(page, f"{role} Help page")
    no_leftovers(page, f"{role} Help page")


def page_help(page, role):
    for slug in PAGES[role]:
        page.goto(f"{BASE}/vk-admin/{slug}", wait_until="load")
        btn = page.get_by_role("button", name="How this page works")
        try:
            btn.wait_for(timeout=20000)
        except Exception:
            ok(False, f"{role} /{slug}: has a How this page works button")
            continue
        btn.click()
        box = page.locator("#page-help")
        box.wait_for(timeout=10000)
        h2 = box.locator("h2").first.inner_text().strip()
        if slug == "money":
            ok(h2 == "Money Manager: Records", f"{role} /money: help shows the Records tab ({h2})")
        else:
            ok(h2 == TITLES[slug], f"{role} /{slug}: help title is '{TITLES[slug]}' ({h2})")
        roots = players(box)
        if ok(len(roots) == 1, f"{role} /{slug}: help has a video"):
            got, n = step_through(roots[0], all_steps=False)
            ok(got >= 2 and n > 1, f"{role} /{slug}: the video plays and steps ({got}/{n})")
        if slug == "money":
            for label, key in MONEY_TABS:
                page.locator("button[aria-pressed]", has_text=re.compile(f"^{label}")).first.click()
                time.sleep(0.3)
                h2 = box.locator("h2").first.inner_text().strip()
                ok(h2 == f"Money Manager: {label}", f"{role} /money {label} tab: help shows that tab ({h2})")
                r = players(box)
                vt = r[0].get_by_role("img", name=re.compile(r"walkthrough$")).first.get_attribute("aria-label") if r else ""
                ok(vt == f"Money Manager: {label} walkthrough", f"{role} /money {label} tab: its own video ({vt})")
                if r:
                    got, n = step_through(r[0])
                    ok(got == n and n > 1, f"{role} /money {label} tab: steps through all {n} steps ({got}/{n})")
        no_leftovers(page, f"{role} /{slug}")


def admin_role(p, role, who, pw):
    br = browser(p)
    ctx = context(br, viewport={"width": 1440, "height": 900})
    page = ctx.new_page()
    w = Watch(page, role)
    sign_in(page, who, pw)
    guide(page, role)
    help_page(page, role)
    page_help(page, role)
    if role == "super":
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(BASE + "/vk-admin/help", wait_until="load")
        page.wait_for_selector("#help-home", timeout=20000)
        time.sleep(0.5)
        over = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        ok(over <= 1, f"super Help page at 390 px has no sideways scroll ({over})")
    ok(not w.errors, f"{role}: no console errors, page errors or failed images {w.errors[:4]}")
    br.close()


FORGOT_STEPS = 7  # HELP.forgot steps in src/components/admin/help.ts


def signed_out_forgot(p):
    """The sign-in page's Forgot password screen: How it works shows the video and the steps."""
    br = browser(p)
    for width, height in ((1440, 900), (390, 844), (360, 780)):
        ctx = context(br, viewport={"width": width, "height": height})
        page = ctx.new_page()
        w = Watch(page, "signed out")
        page.goto(BASE + "/vk-admin", wait_until="load")
        page.wait_for_selector("#admin-id", timeout=20000)
        page.get_by_role("button", name="Forgot password?").click()
        page.wait_for_selector("#forgot-email", timeout=10000)
        toggle = page.get_by_role("button", name="How it works")
        ok(toggle.get_attribute("aria-expanded") == "false" and page.locator("#forgot-help").count() == 0,
           f"{width} px: the Forgot password screen has a closed How it works button")
        toggle.click()
        box = page.locator("#forgot-help")
        box.wait_for(timeout=10000)
        ok(toggle.get_attribute("aria-expanded") == "true", f"{width} px: How it works opens")
        ok(box.locator("h2").first.inner_text().strip() == "Forgot password", f"{width} px: the help title is Forgot password")
        roots = players(box)
        if ok(len(roots) == 1, f"{width} px: How it works has one video"):
            title = roots[0].get_by_role("img", name=re.compile(r"walkthrough$")).first.get_attribute("aria-label")
            ok(title == "Forgot password walkthrough", f"{width} px: it is the Forgot password video ({title})")
            got, n = step_through(roots[0])
            ok(n > 1 and got == n, f"{width} px: the video plays and steps through all {n} steps ({got}/{n})")
        steps = box.locator("ol > li")
        ok(steps.count() == FORGOT_STEPS and "Forgot password?" in steps.first.inner_text(),
           f"{width} px: the steps list shows all {FORGOT_STEPS} steps ({steps.count()})")
        ok("login ID" in box.inner_text(), f"{width} px: the tips tell login-ID users to ask the Super Admin")
        images_loaded(page, f"{width} px Forgot password help")
        over = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        ok(over <= 1, f"{width} px: no sideways scroll with the help open ({over})")
        os.makedirs(OUT, exist_ok=True)
        page.screenshot(path=os.path.join(OUT, f"help-forgot-{width}.png"), full_page=True)
        toggle.click()
        ok(page.locator("#forgot-help").count() == 0, f"{width} px: How it works closes again")
        ok(page.locator("#forgot-email").count() == 1, f"{width} px: the email box is still there")
        ok(not w.errors, f"{width} px signed out: no console errors, page errors or failed images {w.errors[:4]}")
        ctx.close()
    br.close()


def customer(p):
    code = d1("SELECT code FROM access_codes WHERE type = 'regular'")[0]["code"]
    br = browser(p)
    ctx = context(br, viewport={"width": 1440, "height": 900})
    ctx.add_init_script("localStorage.setItem('vk.catalogue.help.seen', '1')")
    page = ctx.new_page()
    w = Watch(page, "customer")
    page.goto(BASE + "/", wait_until="load")
    page.wait_for_selector("#code", timeout=20000)
    page.fill("#code", code)
    page.click("button[type=submit]")
    page.wait_for_selector("#name", timeout=15000)
    page.fill("#name", "Help Customer")
    page.fill("#mobile", MOBILE)
    page.click("button[type=submit]")
    page.wait_for_url("**/catalogue**", timeout=20000)
    page.get_by_role("button", name="How it works").first.click()
    dlg = page.locator("dialog[aria-label='How it works']")
    dlg.locator("h2").first.wait_for(timeout=10000)
    roots = players(dlg)
    if ok(len(roots) == 1, "customer: How it works has a video"):
        got, n = step_through(roots[0])
        ok(got == n and n > 1, f"customer: the video steps through all {n} steps ({got}/{n})")
    text = dlg.inner_text()
    for t in ("Enter your access code", "Shop by brand, then category", "Add watches to your list", "Send it on WhatsApp", "Your session time"):
        ok(t in text, f"customer guide has the step '{t}'")
    ok("request access" not in text.lower(), "customer guide no longer talks about requesting access")
    images_loaded(page, "customer guide")
    dlg.get_by_role("button", name="Got it").click()
    no_leftovers(page, "customer catalogue")
    ok(not w.errors, f"customer: no console errors, page errors or failed images {w.errors[:4]}")
    br.close()


def main():
    source_encoding()
    d1("UPDATE users SET pass_hash = NULL WHERE id = 'super'; DELETE FROM auth_failures")
    with sync_playwright() as p:
        sa, r = login_api(p, SUPER, INITIAL)
        ok(r.status == 200, f"Super Admin signs in ({r.status})")
        ok(ensure_login(sa, "E2E Help Staff", STAFF, "staff"), "staff login ready")
        ok(ensure_login(sa, "E2E Help Accounts", ACCOUNTS, "accounts"), "accounts login ready")
        admin_role(p, "super", SUPER, INITIAL)
        admin_role(p, "staff", STAFF, PW)
        admin_role(p, "accounts", ACCOUNTS, PW)
        signed_out_forgot(p)
        customer(p)
    ok(not GARBLED, f"no replay step shows double-encoded characters {GARBLED[:3]}")
    finish()


if __name__ == "__main__":
    main()
