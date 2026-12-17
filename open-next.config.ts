import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default {
  ...defineCloudflareConfig({}),
  // `npm run build` runs the OpenNext build (needed by Workers Builds before
  // `wrangler deploy`). OpenNext then runs the plain Next.js build through this
  // script, so it doesn't call itself in a loop.
  buildCommand: "npm run build:next",
};
