/** GET /api/public/settings: contact details for the footer and WhatsApp buttons. */
import { defaultSettings } from "../../lib/settings";
import type { SiteSettings } from "../../lib/types";
import type { Env } from "../cf";
import { json } from "../http";

const KEYS = Object.keys(defaultSettings) as (keyof SiteSettings)[];

export async function readSettings(env: Env): Promise<SiteSettings> {
  const { results } = await env.DB.prepare("SELECT k, v FROM settings").all<{ k: string; v: string }>();
  const out: SiteSettings = { ...defaultSettings };
  for (const r of results) if ((KEYS as string[]).includes(r.k)) out[r.k as keyof SiteSettings] = r.v;
  return out;
}

async function settings(_req: Request, env: Env): Promise<Response> {
  return json(await readSettings(env), 200, { "cache-control": "public, max-age=60" });
}

export const publicRoutes = {
  "GET /api/public/settings": settings,
};
