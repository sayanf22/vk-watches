// Runs after `opennextjs-cloudflare build` (see package.json "build").
// Copies the prerendered page cache into the Workers static assets, where the read-only
// static-assets incremental cache reads it (`cdn-cgi/_next_cache/<BUILD_ID>/...`; Cloudflare
// serves `cdn-cgi/` assets only to the Worker). OpenNext does this copy itself only in
// `populateCache` / `deploy` / `preview`, and Workers Builds runs `npm run build` then
// `wrangler deploy`, so the copy has to happen here.
// Then checks that the cached pages are exactly the pages in src/server/pages.json and that
// each one has HTML and RSC, so a new page can't silently fall back to the Next.js server.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, ".open-next");
const fail = (msg) => {
  console.error(`postbuild: ${msg}`);
  process.exit(1);
};

const buildId = fs.readFileSync(path.join(out, "assets", "BUILD_ID"), "utf8").trim();
const src = path.join(out, "cache");
const dest = path.join(out, "assets", "cdn-cgi", "_next_cache");
if (!fs.existsSync(path.join(src, buildId))) fail(`no page cache at .open-next/cache/${buildId}`);
fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });

const pageDir = path.join(dest, buildId, "route-cache", "APP_PAGE");
const found = new Set();
const problems = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".cache")) {
      const rel = path.relative(pageDir, p).split(path.sep);
      const at = rel.indexOf("$");
      if (at < 0) continue;
      let route = "/" + rel.slice(at + 1).join("/").replace(/\.cache$/, "");
      if (route === "/index") route = "/";
      if (route === "/_not-found" || route === "/_global-error") continue;
      const entry = JSON.parse(fs.readFileSync(p, "utf8"));
      if (entry.type !== "app" || typeof entry.html !== "string" || typeof entry.rsc !== "string") {
        problems.push(`${route} has no html or rsc in its cache entry`);
      }
      found.add(route);
    }
  }
};
if (fs.existsSync(pageDir)) walk(pageDir);

const listed = new Set(JSON.parse(fs.readFileSync(path.join(root, "src", "server", "pages.json"), "utf8")));
for (const p of found) if (!listed.has(p)) problems.push(`${p} is prerendered but missing from src/server/pages.json`);
for (const p of listed) if (!found.has(p)) problems.push(`${p} is in src/server/pages.json but has no prerendered cache entry`);
if (problems.length) fail(problems.join("\n"));
console.log(`postbuild: ${found.size} pages copied to the static assets cache (build ${buildId}).`);
