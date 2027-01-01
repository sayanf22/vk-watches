"""Local stand-in for Resend's email API, run inside the test process. Nothing is ever sent.

    import mailbox                  # this file (it shadows Python's own mailbox module in e2e/)
    mailbox.start()                 # http://127.0.0.1:9125, once per process
    mailbox.mails(to=None)          # captured emails, oldest first
    mailbox.wait_for(to, count, timeout=10)   # waits until `to` has `count` emails; returns them
    mailbox.token_of(mail)          # the /vk-admin#set=<token> token in an email, or None
    mailbox.fail_next(n)            # the next n sends answer 500

The Worker must be started with
    --var RESEND_API_KEY:local-test-key --var RESEND_API_URL:http://127.0.0.1:9125/emails
POST /emails stores {id, at, auth, body} and answers {"id": ...}. GET /emails and GET /emails/<id>
answer like Resend's list and retrieve ({data: [{id, to, subject, created_at}]} newest first;
{id, to, subject, text, ...}).
"""
import json
import re
import threading
import time
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = "127.0.0.1"
PORT = 9125
TOKEN = re.compile(r"/vk-admin#set=([A-Za-z0-9_-]{43})")

_lock = threading.Lock()
_mails = []
_fail = [0]
_server = [None]


def _summary(m):
    return {"id": m["id"], "to": m["to"], "subject": m["subject"], "created_at": m["created_at"]}


class _Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def _reply(self, code, data):
        raw = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _body(self):
        if self.headers.get("transfer-encoding", "").lower() == "chunked":
            out = b""
            while True:
                size = int(self.rfile.readline().strip() or b"0", 16)
                if not size:
                    self.rfile.readline()
                    return out
                out += self.rfile.read(size)
                self.rfile.readline()
        return self.rfile.read(int(self.headers.get("content-length") or 0))

    def do_POST(self):
        raw = self._body()
        if self.path.split("?")[0] != "/emails":
            return self._reply(404, {"name": "not_found", "message": "Not found"})
        try:
            body = json.loads(raw or b"{}")
        except ValueError:
            body = None
        with _lock:
            if _fail[0] > 0:
                _fail[0] -= 1
                failed = True
            else:
                failed = False
                now = time.time()
                mail = {
                    "id": str(uuid.uuid4()),
                    "at": now,
                    "created_at": datetime.fromtimestamp(now, timezone.utc).isoformat(),
                    "auth": self.headers.get("authorization"),
                    "body": body,
                    "from": (body or {}).get("from"),
                    "to": (body or {}).get("to") or [],
                    "subject": (body or {}).get("subject"),
                    "text": (body or {}).get("text"),
                }
                _mails.append(mail)
        if failed:
            return self._reply(500, {"name": "internal_server_error", "message": "Test failure"})
        self._reply(200, {"id": mail["id"]})

    def do_GET(self):
        path = self.path.split("?")[0]
        with _lock:
            items = list(_mails)
        if path == "/emails":
            return self._reply(200, {"object": "list", "data": [_summary(m) for m in reversed(items)]})
        if path.startswith("/emails/"):
            want = path[len("/emails/"):]
            for m in items:
                if m["id"] == want:
                    return self._reply(200, {**_summary(m), "object": "email", "from": m["from"], "text": m["text"]})
        self._reply(404, {"name": "not_found", "message": "Not found"})


def start():
    """Starts the mailbox once (daemon thread). Raises if the port is taken."""
    if _server[0]:
        return
    srv = ThreadingHTTPServer((HOST, PORT), _Handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    _server[0] = srv


def mails(to=None):
    with _lock:
        items = list(_mails)
    return [m for m in items if to is None or to in (m["to"] or [])]


def wait_for(to, count, timeout=10):
    end = time.time() + timeout
    while True:
        got = mails(to)
        if len(got) >= count or time.time() > end:
            return got
        time.sleep(0.2)


def token_of(mail):
    m = TOKEN.search((mail or {}).get("text") or "")
    return m.group(1) if m else None


def fail_next(n):
    with _lock:
        _fail[0] = n
