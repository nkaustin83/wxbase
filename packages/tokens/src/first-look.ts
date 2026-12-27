// Step 2.24, row L1: the look a person kept, on the page before anything is drawn. Before, a page kept in dark drew light first, and
// turned dark once its code had run: 20 ms against 319 ms, in one run of a built Next.js app.
//
// It must run in the page's head, before the first paint, so it is plain text and no module. The same words are the file
// first-look.js beside this folder, for an app whose content policy takes no script in the page. A test holds the two alike.

/** The words of the script, for a <script> in the page's head. The tag says whose look it is: data-app, and the app's own start. */
export const firstLook: string = [
  "(function () {",
  "  // WX, row L1: the look this device kept, on the page before anything is drawn. In the page's head, before any style.",
  "  // It reads one key on the device, sets three words on the page, and does nothing else.",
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
  "  var mode = word(kept.mode, says.mode || \"light\");",
  "  if (mode === \"system\") mode = matchMedia(\"(prefers-color-scheme: dark)\").matches ? \"dark\" : \"light\";",
  "  html.setAttribute(\"data-look\", word(kept.look, says.look || \"vanilla\"));",
  "  html.setAttribute(\"data-mode\", mode);",
  "  html.setAttribute(\"data-spacing\", word(kept.spacing, says.spacing || \"comfortable\"));",
  "})();",
  "",
].join("\n");
/** Its hash, for an app whose content policy names each script it takes: script-src 'self' 'sha256-...'. */
export const firstLookHash = "sha256-2vaAiVA8UjOL03pC1shB9J1Y4fbo8NyM50p9HVLlsNk=";
