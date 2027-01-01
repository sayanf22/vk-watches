/**
 * The token of a password link from an email: /vk-admin#set=<token>.
 * It is taken from the address bar as soon as this module loads in the browser (and on hashchange)
 * and removed from it at once with history.replaceState; it is kept in memory only. The fragment is
 * never sent to the server or in Referer. The Next.js router patches replaceState and follows the new
 * URL; before it is ready (first load), the URL is cleaned again once it is, so it never writes the
 * old URL back.
 */
import { useSyncExternalStore } from "react";

let token: string | null = null;
let routerSynced = true;
const listeners = new Set<() => void>();

const emit = () => {
  for (const l of listeners) l();
};

const clean = () => window.history.replaceState(null, "", window.location.pathname + window.location.search);

/** Takes a #set= token from the address bar, if there is one. */
function take(): void {
  const h = window.location.hash;
  if (!h.startsWith("#set=")) return;
  clean();
  const t = h.slice(5, 205);
  routerSynced = false;
  if (t !== token) {
    token = t;
    emit();
  }
}

/** Once the router has patched replaceState (after the first commit), clean the URL through it. */
function syncRouter(): void {
  if (routerSynced) return;
  routerSynced = true;
  setTimeout(() => {
    take();
    routerSynced = true;
    clean();
  }, 0);
}

if (typeof window !== "undefined") {
  take();
  window.addEventListener("hashchange", () => {
    take();
    syncRouter();
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  take();
  syncRouter();
  return () => {
    listeners.delete(cb);
  };
}

/** Forgets the token (after the password is saved, or when the person leaves the link screen). */
export function clearLinkToken(): void {
  if (token === null) return;
  token = null;
  emit();
}

/** The link token, or null (always null on the server and during hydration). */
export function useLinkToken(): string | null {
  return useSyncExternalStore(subscribe, () => token, () => null);
}
