"""Browser tests for the admin sign-in page screens and the login rules in the panel.
    python e2e/ui_logins.py https://localhost:8787
  - At 1440x900, 390x844 and 360x780: Sign in -> "Forgot password?" -> "Forgot password"; a login ID
    shows the Super Admin message without asking the server; an email shows "Check your email" with
    that email; no sideways scroll; screenshots e2e/out/logins-*.png.
  - An email link (/vk-admin#set=<token>) opens "Set a new password"; the token leaves the address bar
    and no request URL carries it; 11 characters shows the 12-character error; a good password ->
    "Password saved..." with the login filled in -> sign in reaches /vk-admin/home; the same link again
    shows "This link doesn't work any more".
  - Change password dialog: 11 characters -> "New password needs at least 12 characters.".
  - Who's online, Team tab: the Super Admin's own row shows "Signed in until" and no "+30 min".
Emails go only to the in-process mailbox (mailbox.py, 127.0.0.1:9125): start the server with the
email --var flags (e2e/README.md). Records console and page errors; all must be zero.
Works on any local database: it resets the Super Admin to the first-login secret and removes its
own logins (e2e-lgui-...@example.com, e2e.lgui.id) before and after.
"""
import os
import time

import mailbox
from lib import BASE, api, browser, context, d1, dev_var, finish, ok, request_context, sync_playwright

SUPER = "vkwatches8@gmail.com"
INITIAL = dev_var("SUPER_ADMIN_INITIAL_PASSWORD")
PW = "E2e-Logins-Ui-Pass-1"
NEW_PW = "E2e-Logins-Ui-New-2"
USER = "e2e-lgui-staff@example.com"
NOBODY = "e2e-lgui-nobody@example.com"
ID_LOGIN = "e2e.lgui.id"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
SIZES = [(1440, 900), (390, 844), (360, 780)]
NOT_EMAIL = "You sign in with a login ID, so we can't email you."
SAVED = "Password saved. Sign in with your new password."
GUIDE_SEEN = "for (const r of ['super','staff','accounts']) localStorage.setItem('vk.guide.seen.' + r, '1')"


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


def cleanup():
    mine = "SELECT id FROM users WHERE login LIKE 'e2e-lgui%' OR login = 'e2e.lgui.id'"
    d1(
        f"DELETE FROM email_log WHERE user_id IN ({mine}); "
        f"DELETE FROM password_tokens WHERE user_id IN ({mine}); "
        "DELETE FROM auth_failures; "
        "DELETE FROM users WHERE login LIKE 'e2e-lgui%' OR login = 'e2e.lgui.id'"
    )


class Watch:
    """Collects console errors and page errors, and every request URL, for one page."""

    def __init__(self, page, allow=("401",)):
        self.errors = []
        self.urls = []
        page.on("pageerror", lambda e: self.errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: m.type == "error" and not any(a in m.text for a in allow) and self.errors.append(f"console: {m.text}"))
        page.on("request", lambda r: self.urls.append(r.url))


def h1(page):
    return (page.locator("h1").first.text_content() or "").strip()


def no_sideways_scroll(page, where):
    w = page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
    ok(w[0] <= w[1], f"{where}: no sideways scroll ({w[0]} <= {w[1]})")


def shot(page, name):
    time.sleep(0.6)  # the card's rise animation
    page.screenshot(path=os.path.join(OUT, f"logins-{name}.png"), full_page=True)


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
            alert = page.locator("p[role=alert]")
            msg = alert.text_content() if alert.count() else ""
            if msg and "Too many" in msg and attempt < 2:
                time.sleep(62)
                continue
            return False
    return False


def screens(b):
    for w, h in SIZES:
        c = context(b, viewport={"width": w, "height": h})
        pg = c.new_page()
        watch = Watch(pg)
        pg.goto(BASE + "/vk-admin", wait_until="load")
        pg.wait_for_selector("#admin-id", timeout=20000)
        time.sleep(0.5)
        ok(h1(pg) == "Sign in", f"{w}px: the sign-in screen ({h1(pg)})")
        no_sideways_scroll(pg, f"{w}px sign in")
        shot(pg, f"signin-{w}")
        pg.get_by_role("button", name="Forgot password?").click()
        pg.wait_for_selector("#forgot-email", timeout=10000)
        ok(h1(pg) == "Forgot password", f"{w}px: 'Forgot password?' opens 'Forgot password' ({h1(pg)})")
        label = pg.locator("label[for=forgot-email]").text_content() or ""
        ok(label.strip() == "Email you sign in with", f"{w}px: the box is labelled 'Email you sign in with' ({label})")
        asked = len([u for u in watch.urls if "/api/auth/forgot" in u])
        pg.fill("#forgot-email", ID_LOGIN)
        pg.get_by_role("button", name="Send link").click()
        alert = pg.locator("p[role=alert]")
        try:
            alert.filter(has_text=NOT_EMAIL).wait_for(timeout=5000)
            ok(True, f"{w}px: a login ID shows the Super Admin message")
        except Exception:
            ok(False, f"{w}px: a login ID shows the Super Admin message ({alert.text_content() if alert.count() else ''})")
        ok("Super Admin" in (alert.text_content() or ""), f"{w}px: ... which names the Super Admin")
        ok(len([u for u in watch.urls if "/api/auth/forgot" in u]) == asked, f"{w}px: ... without asking the server")
        no_sideways_scroll(pg, f"{w}px forgot password")
        shot(pg, f"forgot-{w}")
        pg.fill("#forgot-email", NOBODY)
        pg.get_by_role("button", name="Send link").click()
        try:
            pg.locator("h1", has_text="Check your email").wait_for(timeout=10000)
            ok(True, f"{w}px: an email shows 'Check your email'")
        except Exception:
            ok(False, f"{w}px: an email shows 'Check your email' ({h1(pg)})")
        body = pg.locator("main").inner_text()
        ok(NOBODY in body and "60 minutes" in body and "spam" in body, f"{w}px: ... with that email, the 60 minutes and the spam folder")
        no_sideways_scroll(pg, f"{w}px check your email")
        shot(pg, f"sent-{w}")
        pg.get_by_role("button", name="Back to sign in").click()
        pg.wait_for_selector("#admin-id", timeout=10000)
        ok(h1(pg) == "Sign in", f"{w}px: 'Back to sign in' goes back")
        ok(not watch.errors, f"{w}px: no console or page errors {watch.errors[:3]}")
        c.close()


def link_flow(p, b):
    anon = request_context(p)
    before = len(mailbox.mails(USER))
    r = api(anon, "POST", "/api/auth/forgot", {"email": USER})
    got = mailbox.wait_for(USER, before + 1, 10)
    if not ok(r.status == 200 and len(got) > before, f"the reset email reaches the local mailbox ({r.status})"):
        print("FAIL start the server with --var SITE_URL:https://localhost:8787 --var RESEND_API_KEY:local-test-key "
              "--var RESEND_API_URL:http://127.0.0.1:9125/emails (see e2e/README.md)")
        return None
    token = mailbox.token_of(got[-1])
    ok(token is not None and f"https://localhost:8787/vk-admin#set={token}" in (got[-1]["text"] or ""),
       "the email has a https://localhost:8787/vk-admin#set= link")

    c = context(b, viewport={"width": 1440, "height": 900})
    c.add_init_script(GUIDE_SEEN)
    pg = c.new_page()
    watch = Watch(pg)
    pg.goto(BASE + "/vk-admin#set=" + token, wait_until="load")
    try:
        pg.wait_for_selector("#set-pw", timeout=20000)
        ok(True, "the link opens the set-password screen")
    except Exception:
        ok(False, f"the link opens the set-password screen ({h1(pg)})")
        c.close()
        return None
    ok(h1(pg) == "Set a new password", f"its title is 'Set a new password' ({h1(pg)})")
    ok(f"Login: {USER}" in pg.locator("main").inner_text(), "it shows 'Login: <email>'")
    time.sleep(0.5)
    href = pg.evaluate("() => location.href")
    ok("#set=" not in pg.url and token not in pg.url and token not in href, f"the token is gone from the address bar ({href})")
    ok(pg.locator("input[autocomplete=username]").count() == 1, "a hidden username field lets password managers save the login")
    for w, h in SIZES[1:]:
        pg.set_viewport_size({"width": w, "height": h})
        time.sleep(0.3)
        no_sideways_scroll(pg, f"{w}px set a new password")
        shot(pg, f"set-{w}")
    pg.set_viewport_size({"width": 1440, "height": 900})
    shot(pg, "set-1440")

    pg.fill("#set-pw", "Eleven-char")
    pg.fill("#set-pw2", "Eleven-char")
    pg.get_by_role("button", name="Save password").click()
    alert = pg.locator("p[role=alert]")
    try:
        alert.filter(has_text="New password needs at least 12 characters.").wait_for(timeout=5000)
        ok(True, "11 characters shows the 12-character error")
    except Exception:
        ok(False, f"11 characters shows the 12-character error ({alert.text_content() if alert.count() else ''})")
    pg.fill("#set-pw", NEW_PW)
    pg.fill("#set-pw2", NEW_PW)
    pg.get_by_role("button", name="Save password").click()
    try:
        pg.get_by_text(SAVED).wait_for(timeout=10000)
        ok(True, f"saving shows '{SAVED}'")
    except Exception:
        ok(False, f"saving shows '{SAVED}' ({h1(pg)})")
    ok(h1(pg) == "Sign in" and pg.input_value("#admin-id") == USER, f"... on the sign-in form with the login filled in ({pg.input_value('#admin-id')})")
    shot(pg, "saved-1440")
    pg.fill("#admin-pw", NEW_PW)
    pg.click("button[type=submit]")
    try:
        pg.wait_for_url("**/vk-admin/home", timeout=15000)
        pg.wait_for_selector("h1", timeout=20000)
        ok(True, "the new password signs in to /vk-admin/home")
    except Exception:
        ok(False, f"the new password signs in to /vk-admin/home (at {pg.url})")
    ok(not [u for u in watch.urls if token in u], "no request URL carried the token")
    ok(not watch.errors, f"link page: no console or page errors {watch.errors[:3]}")

    # Used link, in a fresh browser: the check answers 400 (expected in the console).
    c2 = context(b, viewport={"width": 360, "height": 780})
    pg2 = c2.new_page()
    watch2 = Watch(pg2, allow=("401", "400"))
    pg2.goto(BASE + "/vk-admin#set=" + token, wait_until="load")
    try:
        pg2.locator("h1", has_text="This link doesn't work any more").wait_for(timeout=20000)
        ok(True, "the same link again shows 'This link doesn't work any more'")
    except Exception:
        ok(False, f"the same link again shows 'This link doesn't work any more' ({h1(pg2)})")
    body = pg2.locator("main").inner_text()
    ok("Ask for a new link" in body and "Back to sign in" in body, "... with 'Ask for a new link' and 'Back to sign in'")
    no_sideways_scroll(pg2, "360px link doesn't work")
    shot(pg2, "bad-360")
    pg2.get_by_role("button", name="Ask for a new link").click()
    pg2.wait_for_selector("#forgot-email", timeout=10000)
    ok(h1(pg2) == "Forgot password", "'Ask for a new link' opens Forgot password")
    ok(not watch2.errors, f"used link page: no console or page errors {watch2.errors[:3]}")
    c2.close()
    return c, pg


def change_password(pg):
    side = pg.locator("aside").get_by_role("button", name="Change password")
    side.click()
    dlg = pg.get_by_role("dialog", name="Change password")
    dlg.locator("input[autocomplete=current-password]").fill(NEW_PW)
    dlg.locator("input[autocomplete=new-password]").nth(0).fill("Eleven-char")
    dlg.locator("input[autocomplete=new-password]").nth(1).fill("Eleven-char")
    dlg.locator("button[type=submit]").click()
    alert = dlg.locator("p[role=alert]")
    try:
        alert.filter(has_text="New password needs at least 12 characters.").wait_for(timeout=5000)
        ok(True, "Change password with 11 characters shows 'New password needs at least 12 characters.'")
    except Exception:
        ok(False, f"Change password with 11 characters shows the 12-character error ({alert.text_content() if alert.count() else ''})")


def online(b):
    c = context(b, viewport={"width": 1440, "height": 900})
    c.add_init_script(GUIDE_SEEN)
    pg = c.new_page()
    watch = Watch(pg)
    if not ok(sign_in(pg, SUPER, INITIAL), "the Super Admin signs in in the browser"):
        c.close()
        return
    pg.goto(BASE + "/vk-admin/online", wait_until="load")
    pg.locator("h1", has_text="Who's online").wait_for(timeout=20000)
    pg.locator("button[aria-pressed]", has_text="Team").click()
    me = pg.locator("li", has=pg.get_by_text("You", exact=True))
    try:
        me.first.wait_for(timeout=15000)
    except Exception:
        pass
    text = me.first.inner_text() if me.count() else ""
    ok("Signed in until" in text, f"Who's online Team tab: the Super Admin's row shows 'Signed in until' ({text[:120]!r})")
    ok(me.count() == 1 and me.first.locator("button", has_text="+30 min").count() == 0, "... and no '+30 min' button")
    ok(pg.locator("button", has_text="+30 min").count() == 0, "no team row has a '+time' button")
    shot(pg, "online-team-1440")
    ok(not watch.errors, f"Who's online: no console or page errors {watch.errors[:3]}")
    c.close()


with sync_playwright() as p:
    print(f"ui_logins against {BASE}")
    os.makedirs(OUT, exist_ok=True)
    cleanup()
    d1("UPDATE users SET pass_hash = NULL WHERE id = 'super'")
    mailbox.start()
    sa, r = login_api(p, SUPER, INITIAL)
    ok(r.status == 200, f"Super Admin signs in through the API ({r.status})")
    r = act(sa, "team.create", {"name": "E2E Lgui Staff", "login": USER, "role": "staff", "password": PW})
    ok(r.status == 200, f"staff login {USER} made ({r.status})")
    r = act(sa, "team.create", {"name": "E2E Lgui Id", "login": ID_LOGIN, "role": "accounts", "password": PW})
    ok(r.status == 200, f"login ID {ID_LOGIN} made ({r.status})")
    b = browser(p)
    screens(b)
    d1("DELETE FROM auth_failures WHERE key LIKE 'forgot%'")
    res = link_flow(p, b)
    if res:
        c, pg = res
        change_password(pg)
        c.close()
    online(b)
    b.close()
    cleanup()

finish()
