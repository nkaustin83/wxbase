// Step 2.24, row L1: the look a person kept, on the page before anything is drawn. Before, a page kept in dark drew light first, and
// turned dark once its code had run: 20 ms against 319 ms, in one run of a built Next.js app.
//
// It must run in the page's head, before the first paint, so it is plain text and no module. The same words are the file
// first-look.js beside this folder, for an app whose content policy takes no script in the page. A test holds the two alike.
import type { Mode, Spacing } from "./index";

/**
 * Step 2.45: the light or dark an app's own pages from before WX keep, in the browser's storage. `key` is the name they keep it under,
 * and `light` and `dark` are their words. `system` is their word for a person who goes by the computer, or null when they keep nothing for
 * that person. Give the same one to AppMount and to `firstLookTag`.
 */
export type OwnMode = { key: string; light: string; dark: string; system: string | null };
export type FirstLookTag = { app: string; look?: string | undefined; mode?: Mode | "system" | undefined; spacing?: Spacing | undefined; ownMode?: OwnMode | undefined };
/**
 * What the script's tag says: whose look it is, where a person who kept nothing starts, and the app's own light or dark. Spread it on the
 * tag: <script src="/first-look.js" {...firstLookTag({ app: "harbor", ownMode })} />
 */
export function firstLookTag({ app, look, mode, spacing, ownMode }: FirstLookTag): Record<`data-${string}`, string> {
  const says = { app, look, mode, spacing, "own-key": ownMode?.key, "own-light": ownMode?.light, "own-dark": ownMode?.dark, "own-system": ownMode?.system };
  return Object.fromEntries(Object.entries(says).flatMap(([k, v]) => (typeof v === "string" ? [[`data-${k}`, v]] : [])));
}

/** The words of the script, for a <script> in the page's head. The tag says whose look it is: data-app, and the app's own start. */
export const firstLook: string = [
  "(function () {",
  "  // WX, row L1: the look this device kept, on the page before anything is drawn. In the page's head, before any style.",
  "  // It reads one key on the device, and a second when the app's own pages keep light or dark. It sets three words on the page, and",
  "  // does nothing else.",
  "  var html = document.documentElement;",
  "  var at = document.currentScript;",
  "  var says = (at && at.dataset) || {};",
  "  var kept = {};",
  "  try {",
  "    kept = JSON.parse(localStorage.getItem(\"wx.\" + says.app + \".look\")) || {};",
  "  } catch {",
  "    // Nothing is kept, or the browser keeps nothing. The app's own start stands.",
  "  }",
  "  var word = function (v, or) {",
  "    return typeof v === \"string\" && /^[a-z0-9-]+$/.test(v) ? v : or;",
  "  };",
  "  var start = says.mode || \"light\";",
  "  var mode = word(kept.mode, start);",
  "  if (says.ownKey) {",
  "    // The app's own key says it, and nothing kept here does. A word it does not know is the system's.",
  "    mode = start;",
  "    try {",
  "      var own = localStorage.getItem(says.ownKey);",
  "      if (own === says.ownLight) mode = \"light\";",
  "      else if (own === says.ownDark) mode = \"dark\";",
  "      else if (own !== null || says.ownSystem === undefined) mode = \"system\";",
  "    } catch {",
  "      // The browser keeps nothing. The app's own start stands.",
  "    }",
  "  }",
  "  if (mode === \"system\") mode = matchMedia(\"(prefers-color-scheme: dark)\").matches ? \"dark\" : \"light\";",
  "  html.setAttribute(\"data-look\", word(kept.look, says.look || \"vanilla\"));",
  "  html.setAttribute(\"data-mode\", mode);",
  "  html.setAttribute(\"data-spacing\", word(kept.spacing, says.spacing || \"comfortable\"));",
  "})();",
  "",
].join("\n");
/** Its hash, for an app whose content policy names each script it takes: script-src 'self' 'sha256-...'. */
export const firstLookHash = "sha256-qKeq74NiIMam23F6TMSlK4CeH65rn55bx+FbeolQZ04=";
