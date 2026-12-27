"""Photo storage in R2 over its S3 API (see e2e/README.md, "R2 photo storage").

Needs two local servers: the S3 bucket on port 9000 and the app on 8787 started with the
R2_* values that point at it. Usage: python e2e/r2_storage.py https://localhost:8787
"""
import io
import random
import time
import urllib.request

from PIL import Image

from lib import BASE, api, d1, dev_var, finish, ok, request_context, sync_playwright

PUBLIC = "http://127.0.0.1:9000/cdn-cgi/local/r2/public/vk-photos-test/photos/"
SUPER = "vkwatches8@gmail.com"


def webp():
    img = Image.new("RGB", (64, 64), tuple(random.randrange(256) for _ in range(3)))
    buf = io.BytesIO()
    img.save(buf, "WEBP", quality=80)
    return buf.getvalue()


def in_bucket(photo_id):
    try:
        with urllib.request.urlopen(PUBLIC + photo_id, timeout=20) as r:
            return r.read()
    except urllib.error.HTTPError:
        return None


def media(sql):
    return d1(sql, "vk-watches-media")


with sync_playwright() as p:
    d1("UPDATE users SET pass_hash = NULL WHERE id = 'super'; DELETE FROM auth_failures;")
    admin = request_context(p)
    r = api(admin, "POST", "/api/auth/login", {"login": SUPER, "password": dev_var("SUPER_ADMIN_INITIAL_PASSWORD")})
    ok(r.status == 200, f"super admin signs in ({r.status})")

    data = webp()
    up = admin.fetch(BASE + "/api/admin/media", method="POST", data=data,
                     headers={"origin": BASE, "content-type": "image/webp"})
    ok(up.status == 200, f"upload answers 200 ({up.status} {up.text()[:200]})")
    photo_id = up.json()["id"]

    row = media(f"SELECT length(bytes) AS stored, size FROM photos WHERE id = '{photo_id}'")[0]
    ok(row["stored"] == 0 and row["size"] == len(data), f"D1 keeps only the listing, not the file {row}")
    ok(in_bucket(photo_id) == data, "the file is in the R2 bucket, byte for byte")

    anon = request_context(p)
    got = anon.fetch(BASE + f"/api/media/{photo_id}")
    ok(got.status == 200 and got.body() == data, f"photo is served from R2 ({got.status})")
    ok(got.headers.get("content-type") == "image/webp", "content type kept")
    ok("immutable" in got.headers.get("cache-control", ""), "browser may cache it for a year")
    same = anon.fetch(BASE + f"/api/media/{photo_id}", headers={"if-none-match": f'"{photo_id}"'})
    ok(same.status == 304, f"repeat request answers 304 ({same.status})")
    ok(anon.fetch(BASE + "/api/media/" + "0" * 64).status == 404, "unknown photo is 404")

    again = admin.fetch(BASE + "/api/admin/media", method="POST", data=data,
                        headers={"origin": BASE, "content-type": "image/webp"})
    ok(again.status == 200 and again.json()["id"] == photo_id, "same photo twice gives the same id")
    ok(media(f"SELECT COUNT(*) AS n FROM photos WHERE id = '{photo_id}'")[0]["n"] == 1, "stored once")

    # A photo saved in D1 before R2 was set up keeps working.
    old_id = "%064x" % random.getrandbits(256)
    old = webp()
    media(f"INSERT INTO photos (id, mime, bytes, size, created_at) VALUES ('{old_id}', 'image/webp', X'{old.hex()}', {len(old)}, 1)")
    got = anon.fetch(BASE + f"/api/media/{old_id}")
    ok(got.status == 200 and got.body() == old, f"older D1 photo still served ({got.status})")

    # The daily clean-up (20:00 UTC run) removes unused photos from D1 and from R2.
    media(f"UPDATE photos SET created_at = 1 WHERE id = '{photo_id}'")
    at = int(time.time() // 86400 * 86400 + 20 * 3600 + 60) * 1000
    cron = anon.fetch(BASE + f"/cdn-cgi/local/scheduled?cron=*/15+*+*+*+*&time={at}")
    ok(cron.status == 200, f"cron runs ({cron.status})")
    time.sleep(3)
    ok(media(f"SELECT COUNT(*) AS n FROM photos WHERE id IN ('{photo_id}', '{old_id}')")[0]["n"] == 0, "unused photos leave the list")
    ok(in_bucket(photo_id) is None, "unused photo is deleted from the bucket")

    d1("UPDATE users SET pass_hash = NULL WHERE id = 'super';")
finish()
