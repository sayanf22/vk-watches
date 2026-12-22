/** Every page path of the app (all prerendered). scripts/postbuild.mjs checks this list against the build. */
import list from "./pages.json";

export const PAGES: ReadonlySet<string> = new Set<string>(list);
