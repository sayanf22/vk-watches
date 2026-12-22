/**
 * Worker request handling (called from worker/entry.js).
 *  - /api/*        answered here, never loads the Next.js server
 *  - /vk-admin/*   plain 404 unless the request has a live admin session (the login page /vk-admin is open)
 *  - everything else goes to the Next.js app (OpenNext)
 * Every response gets the security headers; API and admin pages are never cached.
 */
import type { Ctx, Env, NextHandler, Scheduled } from "./cf";
import { handleScheduled as runCron } from "./cron";
import { ApiError, err, sameOrigin, withSecurityHeaders } from "./http";
import { actionRoutes } from "./actions/index";
import { accessRoutes } from "./routes/access";
import { authRoutes } from "./routes/auth";
import { catalogueRoutes } from "./routes/catalogue";
import { listRoutes } from "./routes/list";
import { MEDIA_PATH, mediaRoutes, serveMedia } from "./routes/media";
import { publicRoutes } from "./routes/public";
import { syncRoutes } from "./routes/sync";
import { getAdmin } from "./session";
import { friendlyDbError } from "./tx";

type Route = (req: Request, env: Env, ctx: Ctx) => Promise<Response>;

const ROUTES: Record<string, Route> = {
  ...authRoutes,
  ...accessRoutes,
  ...publicRoutes,
  ...syncRoutes,
  ...catalogueRoutes,
  ...listRoutes,
  ...mediaRoutes,
  ...actionRoutes,
};

const PATHS = new Set(Object.keys(ROUTES).map((k) => k.slice(k.indexOf(" ") + 1)));

/** API paths that may be cached by the browser (they set their own Cache-Control). */
const CACHEABLE = new Set(["/api/public/settings"]);

const NOT_FOUND_HTML =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found</title></head>' +
  '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#161616;color:#F5F5F5;font-family:system-ui,sans-serif">' +
  '<p style="font-size:18px;font-weight:600">404 · This page could not be found.</p></body></html>';

function notFoundPage(): Response {
  return new Response(NOT_FOUND_HTML, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
}

async function api(req: Request, env: Env, ctx: Ctx, path: string): Promise<Response> {
  const photo = MEDIA_PATH.exec(path);
  if (photo) {
    if (req.method !== "GET") return err(405, "Method not allowed.");
    try {
      return await serveMedia(req, env, photo[1]);
    } catch (e) {
      console.error("API error", path, e);
      return err(500, "Something went wrong. Please try again.");
    }
  }
  const route = ROUTES[`${req.method} ${path}`];
  if (!route) return PATHS.has(path) ? err(405, "Method not allowed.") : err(404, "Not found.");
  if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req)) return err(403, "This request was blocked.");
  try {
    return await route(req, env, ctx);
  } catch (e) {
    const x = friendlyDbError(e);
    if (x instanceof ApiError) return err(x.status, x.message, x.extra);
    console.error("API error", path, e);
    return err(500, "Something went wrong. Please try again.");
  }
}

export async function handleFetch(req: Request, env: Env, ctx: Ctx, next: NextHandler): Promise<Response> {
  const path = new URL(req.url).pathname;
  if (path.startsWith("/api/")) {
    const res = await api(req, env, ctx, path);
    // Photos keep their own long cache, except error answers.
    const cacheable = CACHEABLE.has(path) || (MEDIA_PATH.test(path) && (res.status === 200 || res.status === 304));
    return withSecurityHeaders(res, { noStore: !cacheable });
  }
  if (path.startsWith("/vk-admin/") && path !== "/vk-admin/") {
    const admin = await getAdmin(env, req);
    const res = admin ? await next.fetch(req, env, ctx) : notFoundPage();
    return withSecurityHeaders(res, { noStore: true });
  }
  return withSecurityHeaders(await next.fetch(req, env, ctx), { noStore: false });
}

export async function handleScheduled(c: Scheduled, env: Env): Promise<void> {
  await runCron(c, env);
}
