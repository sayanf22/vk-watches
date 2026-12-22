/**
 * Panel writes. Every change is one call to POST /api/admin/action:
 *
 *   await act("warehouse.save", { name, place });
 *
 * The server checks the role and the input, writes in one atomic batch and
 * answers with a small JSON result. After a success the store syncs, so the page
 * shows the new data. A 401 (signed out elsewhere) sends the panel to the sign-in page.
 */
import { useCallback, useState } from "react";
import { toast } from "@/components/admin/ui";
import { markSignedOut } from "./auth";
import { resetStore, syncNow } from "./db";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function act<T = Record<string, unknown>>(type: string, input: Record<string, unknown> = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api/admin/action", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type, input }),
    });
  } catch {
    throw new ApiError("No connection. Check the internet and try again.", 0, {});
  }
  const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) {
    if (r.status === 401) {
      resetStore();
      markSignedOut();
    }
    throw new ApiError(typeof body.error === "string" ? body.error : "Something went wrong. Please try again.", r.status, body);
  }
  await syncNow().catch(() => {});
  return body as T;
}

/** Uploads one resized product photo (WebP or JPEG) and returns its URL, /api/media/<id>. */
export async function uploadPhoto(blob: Blob): Promise<string> {
  let r: Response;
  try {
    r = await fetch("/api/admin/media", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": blob.type },
      body: blob,
    });
  } catch {
    throw new ApiError("No connection. Check the internet and try again.", 0, {});
  }
  const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok || typeof body.url !== "string") {
    if (r.status === 401) {
      resetStore();
      markSignedOut();
    }
    const msg = r.status === 413 ? "Photo is too big. Try a smaller photo." : typeof body.error === "string" ? body.error.replace(/([^.])$/, "$1.") : "The photo couldn't be uploaded. Please try again.";
    throw new ApiError(msg, r.status, body);
  }
  return body.url;
}

/**
 * For buttons: run(type, input) resolves to the result, or null after showing the
 * error as a toast. busy is true while a call is waiting, so the button can be disabled.
 */
export function useAction(): [<T = Record<string, unknown>>(type: string, input?: Record<string, unknown>) => Promise<T | null>, boolean] {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <T = Record<string, unknown>>(type: string, input: Record<string, unknown> = {}): Promise<T | null> => {
    setBusy(true);
    try {
      return await act<T>(type, input);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong. Please try again.", "bad");
      return null;
    } finally {
      setBusy(false);
    }
  }, []);
  return [run, busy];
}
