(function () {
  // WX, row L1: the look this device kept, on the page before anything is drawn. In the page's head, before any style.
  // It reads one key on the device, and a second when the app's own pages keep light or dark. It sets three words on the page, and
  // does nothing else.
  var html = document.documentElement;
  var at = document.currentScript;
  var says = (at && at.dataset) || {};
  var kept = {};
  try {
    kept = JSON.parse(localStorage.getItem("wx." + says.app + ".look")) || {};
  } catch {
    // Nothing is kept, or the browser keeps nothing. The app's own start stands.
  }
  var word = function (v, or) {
    return typeof v === "string" && /^[a-z0-9-]+$/.test(v) ? v : or;
  };
  var start = says.mode || "light";
  var mode = word(kept.mode, start);
  if (says.ownKey) {
    // The app's own key says it, and nothing kept here does. A word it does not know is the system's.
    mode = start;
    try {
      var own = localStorage.getItem(says.ownKey);
      if (own === says.ownLight) mode = "light";
      else if (own === says.ownDark) mode = "dark";
      else if (own !== null || says.ownSystem === undefined) mode = "system";
    } catch {
      // The browser keeps nothing. The app's own start stands.
    }
  }
  if (mode === "system") mode = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  html.setAttribute("data-look", word(kept.look, says.look || "vanilla"));
  html.setAttribute("data-mode", mode);
  html.setAttribute("data-spacing", word(kept.spacing, says.spacing || "comfortable"));
})();
