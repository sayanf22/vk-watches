"""Pages are served from the prerendered cache in static assets (no Next.js server), with the right
headers, the admin 404 gate, the Worker's own 404 for unknown paths, and static robots.txt / icons.
    python e2e/pages_static.py https://localhost:8787
Works on a fresh database or after the other scripts (it resets the Super Admin to the first-login
secret, like the others). Also opens / and /vk-admin in Chrome at 1440 and 390 px: no CSP
violations, no console errors, no sideways scroll.
"""
import json
import os
from lib import BASE, ROOT, browser, context, d1, dev_var, finish, ok, sync_playwright

SUPER = "vkwatches8@gmail.com"
INITIAL = dev_var("SUPER_ADMIN_INITIAL_PASSWORD")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
with open(os.path.join(ROOT, "src", "server", "pages.json"), encoding="utf-8") as f:
    PAGES = json.load(f)
ADMIN = [p for p in PAGES if p.startswith("/vk-admin/")]
OPEN = [p for p in PAGES if p not in ADMIN]
RSC = {"rsc": "1"}
TREE = {"rsc": "1", "next-router-prefetch": "1", "next-router-segment-prefetch": "/_tree"}


def get(ctx, path, headers=None, **kw):
    r = ctx.get(BASE + path, headers=headers or {}, max_redirects=0, **kw)
    h = {x["name"].lower(): x["value"] for x in r.headers_array}
    return r.status, h, r.body()


def is_404_page(status, h, body):
    return status == 404 and b"Page not found" in body and "no-store" in h.get("cache-control", "") and "x-opennext-cache" not in h


with sync_playwright() as p:
    anon = p.request.new_context(ignore_https_errors=True, user_agent=UA)
    d1("DELETE FROM auth_failures; UPDATE users SET pass_hash = NULL WHERE id = 'super'")

    # Open pages: HTML, RSC and segment prefetch answered from the cache.
    for path in OPEN:
        s, h, b = get(anon, path)
        ok(s == 200 and h.get("content-type", "").startswith("text/html") and h.get("x-opennext-cache") == "HIT",
           f"GET {path} -> 200 text/html, x-opennext-cache HIT ({s} {h.get('x-opennext-cache')})")
        ok(h.get("cache-control") == "private, no-cache", f"GET {path} is private, no-cache ({h.get('cache-control')})")
        ok("default-src 'self'" in h.get("content-security-policy", "") and "max-age" in h.get("strict-transport-security", ""),
           f"GET {path} has CSP and HSTS")
        s, h, b = get(anon, path, RSC)
        ok(s == 200 and h.get("content-type", "").startswith("text/x-component") and h.get("x-opennext-cache") == "HIT",
           f"RSC {path} -> 200 text/x-component HIT ({s} {h.get('content-type')} {h.get('x-opennext-cache')})")
        s, h, b = get(anon, path, TREE)
        ok(s == 200 and h.get("x-opennext-cache") == "HIT", f"segment prefetch /_tree {path} -> 200 HIT ({s} {h.get('x-opennext-cache')})")

    # Admin pages without a session: the shared 404, never cached; RSC too.
    for path in ADMIN:
        ok(is_404_page(*get(anon, path)), f"GET {path} without a session -> shared 404, no-store")
    ok(is_404_page(*get(anon, "/vk-admin/sales", RSC)), "RSC /vk-admin/sales without a session -> 404")

    # Signed in: served from the cache, private, no-store.
    adm = p.request.new_context(ignore_https_errors=True, user_agent=UA)
    r = adm.post(BASE + "/api/auth/login", data=json.dumps({"login": SUPER, "password": INITIAL}),
                 headers={"content-type": "application/json", "origin": BASE})
    ok(r.status == 200, f"Super Admin signs in ({r.status})")
    for path in ADMIN:
        s, h, b = get(adm, path)
        ok(s == 200 and h.get("x-opennext-cache") == "HIT" and h.get("cache-control") == "private, no-store",
           f"GET {path} signed in -> 200 HIT private, no-store ({s} {h.get('x-opennext-cache')} {h.get('cache-control')})")
        s, h, b = get(adm, path, RSC)
        ok(s == 200 and h.get("x-opennext-cache") == "HIT" and h.get("cache-control") == "private, no-store",
           f"RSC {path} signed in -> 200 HIT private, no-store ({s} {h.get('x-opennext-cache')})")
    s, h, b = get(adm, "/vk-admin/sales", TREE)
    ok(s == 200 and h.get("x-opennext-cache") == "HIT", f"segment prefetch /_tree /vk-admin/sales signed in -> HIT ({s})")

    # Request headers that would make OpenNext skip its cache and load the Next.js server are dropped.
    skip = [{"next-action": "x"}, {"x-prerender-revalidate": "x"}]
    for ctx, path, headers in [(anon, path, h) for path in ("/", "/catalogue") for h in skip + [{"cookie": "__prerender_bypass=x"}]] + [
            (adm, "/vk-admin/sales", h) for h in skip]:
        s, h, b = get(ctx, path, headers)
        ok(s == 200 and h.get("x-opennext-cache") == "HIT", f"GET {path} with {next(iter(headers))} -> 200 HIT ({s} {h.get('x-opennext-cache')})")

    # Unknown paths: the Worker's 404, Next.js not involved (no x-opennext-cache).
    for ctx, label in ((anon, "no session"), (adm, "signed in")):
        for path in ("/nope", "/vk-admin/nope", "/_next/static/missing.js", "/vk-admin/%73ales", "/Catalogue"):
            ok(is_404_page(*get(ctx, path)), f"GET {path} ({label}) -> shared 404 from the Worker")
    s, h, b = get(anon, "/vk-admin/sales/?x=1")
    ok(s == 308 and h.get("location", "").endswith("/vk-admin/sales?x=1"), f"/vk-admin/sales/?x=1 -> 308 /vk-admin/sales?x=1 ({s} {h.get('location')})")
    s, h, b = get(anon, "/catalogue/")
    ok(s == 308 and h.get("location", "").endswith("/catalogue"), f"/catalogue/ -> 308 /catalogue ({s})")
    r = anon.post(BASE + "/", data="x", headers={"origin": BASE}, max_redirects=0)
    ok(r.status == 405, f"POST / -> 405 ({r.status})")

    # Static files.
    s, h, b = get(anon, "/robots.txt")
    ok(s == 200 and b"Disallow: /" in b and b"User-agent: *" in b, f"/robots.txt -> 200 Disallow: / ({s})")
    for path in ("/icon.png", "/apple-icon.png", "/favicon.ico"):
        s, h, b = get(anon, path)
        ok(s == 200 and h.get("content-type", "").startswith("image/") and len(b) > 100, f"{path} -> 200 {h.get('content-type')}")
    s, h, b = get(anon, "/")
    ok(b'rel="icon" href="/icon.png"' in b and b'rel="apple-touch-icon" href="/apple-icon.png"' in b, "the home page links /icon.png and /apple-icon.png")

    # Browser: no CSP violations or console errors, no sideways scroll.
    br = browser(p)
    for w, hgt in ((1440, 900), (390, 844)):
        bc = context(br, viewport={"width": w, "height": hgt})
        pg = bc.new_page()
        csp, errs = [], []
        pg.on("console", lambda m: ("Content Security Policy" in m.text and csp.append(m.text)) or (m.type == "error" and errs.append(m.text)))
        pg.on("pageerror", lambda e: errs.append(str(e)))
        for path, sel in (("/", "input"), ("/vk-admin", "#admin-id")):
            pg.goto(BASE + path, wait_until="load")
            pg.wait_for_selector(sel, timeout=20000)
            pg.wait_for_timeout(500)
            sw = pg.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
            ok(sw <= 1, f"{path} at {w} px: no sideways scroll ({sw})")
        pg.goto(BASE + "/nope", wait_until="load")
        ok(pg.get_by_role("link", name="Go to the start page").count() == 1, f"404 page at {w} px has a link to the start page")
        ok(not csp, f"no CSP violations at {w} px {csp[:2]}")
        # Expected: 401 from /api/auth/me on the sign-in page, 404 for /nope.
        bad = [e for e in errs if "status of 401" not in e and "status of 404" not in e]
        ok(not bad, f"no console errors at {w} px {bad[:2]}")
        bc.close()
    br.close()
finish()
