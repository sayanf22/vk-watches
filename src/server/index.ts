/**
 * Worker request handling (called from worker/entry.js).
 *  - /api/*        answered here, never loads the Next.js server
 *  - pages         only the paths in pages.json; any other path gets the plain 404 from here,
 *                  and a page path with a trailing slash is redirected (308) to the path without it
 *  - /vk-admin/<page>  plain 404 unless the request has a live admin session (the login page /vk-admin is open)
 *  - pages go to OpenNext, whose cache interception answers HTML, RSC and segment prefetches from the
 *    prerendered cache in static assets, so the Next.js server is not loaded (open-next.config.ts).
 *    The copy OpenNext gets has no cookie, next-action or x-prerender-revalidate header: each of them
 *    would make it load the server, and no page reads them
 * Every response gets the security headers; API and admin pages are never cached, and the open pages
 * are `private, no-cache` (no shared caches).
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
import { passwordRoutes } from "./routes/password";
import { publicRoutes } from "./routes/public";
import { syncRoutes } from "./routes/sync";
import { PAGES } from "./pages";
import { getAdmin } from "./session";
import { siteUrl } from "./email";
import { friendlyDbError } from "./tx";

type Route = (req: Request, env: Env, ctx: Ctx) => Promise<Response>;

const ROUTES: Record<string, Route> = {
  ...authRoutes,
  ...passwordRoutes,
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

/** The one 404 page: unknown paths, and admin pages without a session. Served here, never by Next.js. */
const NOT_FOUND_HTML =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<meta name="robots" content="noindex"><title>Page not found - VK Watches</title></head>' +
  '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:#161616;color:#F5F5F5;font-family:system-ui,-apple-system,Segoe UI,sans-serif;text-align:center">' +
  '<main><h1 style="margin:0;font-size:24px;font-weight:700">Page not found</h1>' +
  '<p style="margin:12px 0 24px;font-size:16px;font-weight:400;color:#B9BDC7">Check the link, or go to the start page.</p>' +
  '<a href="/" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#6FA8FF;color:#161616;font-size:15px;font-weight:600;text-decoration:none">Go to the start page</a>' +
  "</main></body></html>";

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

/** The page request as OpenNext gets it, without the headers that make it skip the prerendered cache. */
function forNext(req: Request): Request {
  const copy = new Request(req);
  for (const h of ["cookie", "next-action", "x-prerender-revalidate"]) copy.headers.delete(h);
  return copy;
}

/** www.<site> and *.workers.dev send visitors to SITE_URL (vkwatches.in), keeping the path. */
function toCanonical(req: Request, env: Env): Response | null {
  const site = siteUrl(env);
  if (!site) return null;
  const url = new URL(req.url);
  const home = new URL(site);
  if (url.host === home.host) return null;
  if (url.hostname !== `www.${home.hostname}` && !url.hostname.endsWith(".workers.dev")) return null;
  return withSecurityHeaders(Response.redirect(`${site}${url.pathname}${url.search}`, 308), { noStore: true });
}

export async function handleFetch(req: Request, env: Env, ctx: Ctx, next: NextHandler): Promise<Response> {
  const moved = toCanonical(req, env);
  if (moved) return moved;
  const path = new URL(req.url).pathname;
  if (path.startsWith("/api/")) {
    const res = await api(req, env, ctx, path);
    // Photos keep their own long cache, except error answers.
    const cacheable = CACHEABLE.has(path) || (MEDIA_PATH.test(path) && (res.status === 200 || res.status === 304));
    return withSecurityHeaders(res, { noStore: !cacheable });
  }
  // Pages. Static files (public/, /_next/static/) never reach the Worker: static assets serve them first.
  if (path.length > 1 && path.endsWith("/") && PAGES.has(path.slice(0, -1))) {
    const url = new URL(req.url);
    return withSecurityHeaders(Response.redirect(new URL(path.slice(0, -1) + url.search, url).toString(), 308), { noStore: true });
  }
  if (!PAGES.has(path)) return withSecurityHeaders(notFoundPage(), { noStore: true });
  // Every page is prerendered and the app has no server actions: only GET and HEAD make sense.
  if (req.method !== "GET" && req.method !== "HEAD") {
    return withSecurityHeaders(new Response("Method not allowed.", { status: 405, headers: { allow: "GET, HEAD" } }), { noStore: true });
  }
  if (path.startsWith("/vk-admin/")) {
    const admin = await getAdmin(env, req);
    const res = admin ? await next.fetch(forNext(req), env, ctx) : notFoundPage();
    return withSecurityHeaders(res, { noStore: true });
  }
  // Open pages (/, /catalogue, /vk-admin): no shared caching; browsers check again after a deploy.
  return withSecurityHeaders(await next.fetch(forNext(req), env, ctx), { noStore: false, cache: "private, no-cache" });
}

export async function handleScheduled(c: Scheduled, env: Env): Promise<void> {
  await runCron(c, env);
}
