// Worker entry. /api/* and the /vk-admin/* session gate are handled in src/server;
// everything else goes to the Next.js app built by OpenNext.
// Plain JS on purpose: tsc and next build never see the generated import below.
import openNext from "../.open-next/worker.js";
import { handleFetch, handleScheduled } from "../src/server/index.ts";

export default {
  fetch: (req, env, ctx) => handleFetch(req, env, ctx, openNext),
  scheduled: (c, env, ctx) => ctx.waitUntil(handleScheduled(c, env)),
};
