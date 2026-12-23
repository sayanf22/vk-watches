"""Shared helpers for the E2E scripts (run against `wrangler dev` with local D1).

    BASE   first command-line argument, default https://localhost:8787
    ok()   prints PASS/FAIL and remembers failures (exit code 1 at the end via finish())
    d1()   runs SQL on the LOCAL main database through scripts/wrangler-local.ps1
"""
import json
import os
import subprocess
import sys

from playwright.sync_api import sync_playwright

os.environ.setdefault("PYTHONIOENCODING", "utf-8")
BASE = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "https://localhost:8787").rstrip("/")
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
FAILS = []


def ok(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg, flush=True)
    if not cond:
        FAILS.append(msg)
    return cond


def finish():
    print(f"\n{'ALL PASS' if not FAILS else str(len(FAILS)) + ' FAILED'}", flush=True)
    sys.exit(1 if FAILS else 0)


def dev_var(name):
    """Reads a value from the local .dev.vars (test secrets)."""
    with open(os.path.join(ROOT, ".dev.vars"), encoding="utf-8") as f:
        for line in f:
            if line.strip().startswith(name + "="):
                return line.split("=", 1)[1].strip()
    raise KeyError(name)


def browser(p):
    return p.chromium.launch(channel="chrome")


def context(b, **kw):
    return b.new_context(ignore_https_errors=True, **kw)


def request_context(p):
    """API client with its own cookie jar."""
    return p.request.new_context(base_url=BASE, ignore_https_errors=True)


class Res:
    def __init__(self, r):
        self.status = r.status
        self.headers = {h["name"].lower(): h["value"] for h in r.headers_array}
        self.set_cookies = [h["value"] for h in r.headers_array if h["name"].lower() == "set-cookie"]
        try:
            self.json = r.json()
        except Exception:
            self.json = None
        self.text = r.text() if self.json is None else ""


def api(ctx, method, path, body=None, origin="same"):
    """origin='same' sends Origin: BASE, None sends no Origin, any other string is sent as is."""
    headers = {}
    if origin == "same":
        headers["origin"] = BASE
    elif origin:
        headers["origin"] = origin
    kw = {"method": method, "headers": headers}
    if body is not None:
        headers["content-type"] = "application/json"
        kw["data"] = json.dumps(body)
    return Res(ctx.fetch(BASE + path, **kw))


def d1(sql, db="vk-watches-db"):
    """Runs SQL on a LOCAL database (default vk-watches-db) and returns the rows of the last statement."""
    cmd = [
        "powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
        os.path.join(ROOT, "scripts", "wrangler-local.ps1"),
        "d1", "execute", db, "--local", "--json", "--command", sql,
    ]
    # A stuck local Wrangler call fails the step instead of hanging the whole run.
    out = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
    text = out.stdout
    start = text.find("[")
    if out.returncode != 0 or start < 0:
        raise RuntimeError(f"d1 failed ({out.returncode}): {text[-800:]} {out.stderr[-800:]}")
    data = json.loads(text[start:])
    return data[-1]["results"] if data else []


__all__ = ["BASE", "ok", "finish", "dev_var", "browser", "context", "request_context", "api", "d1", "sync_playwright"]
