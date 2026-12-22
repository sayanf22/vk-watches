import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";
export default {
  // Every page is prerendered (force-static), so pages are served from the read-only
  // Workers Static Assets cache. Cache interception answers HTML, RSC and segment
  // prefetch requests from that cache without loading the Next.js server, which keeps
  // page requests inside the Workers Free CPU limit. scripts/postbuild.mjs copies the
  // cache files into the assets during `npm run build`.
  // Interception does not work with PPR: Cache Components stay off in next.config.ts.
  ...defineCloudflareConfig({ incrementalCache: staticAssetsIncrementalCache, enableCacheInterception: true }),
  // `npm run build` runs the OpenNext build (needed by Workers Builds before
  // `wrangler deploy`). OpenNext then runs the plain Next.js build through this
  // script, so it doesn't call itself in a loop.
  buildCommand: "npm run build:next",
};
