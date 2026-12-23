// A part that stays put while the rest scrolls covers what scrolls under it: the Brief's strip of circles on a narrow
// stage, and a channel's box at a float's foot. Two rules keep it from hiding anything. It sits flush with its
// scroller's edge, so nothing peeks past it through the scroller's padding. And the scroller keeps that much room clear
// for whatever is brought into view: a click on a circle, a found line, or the keyboard's next stop. Rows F11 and S7e.
// Step 1.92, Lines' door 29: an app's own bar has the same need, so the shell gives this out.

/** The element around this one. At the top of a Canvas, a shadow root, that is the Canvas itself, its host. */
const outside = (el: Element): HTMLElement | null => {
  if (el.parentElement) return el.parentElement;
  const root = el.getRootNode();
  return root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : null;
};
/** What scrolls this part. Inside a Canvas it is often the Canvas, which the search has to step out to. */
const scrollerOf = (el: HTMLElement): HTMLElement | null => {
  for (let p = outside(el); p; p = outside(p)) {
    const o = getComputedStyle(p).overflowY;
    if (o === "auto" || o === "scroll") return p;
  }
  return null;
};

/**
 * How tall a part is laid out, in pixels, with its own padding and lines. An app's own surface has the browser's plain boxes,
 * where the style's height leaves both out, so a bar kept room for its words and no more.
 */
const tallOf = (el: HTMLElement): number => {
  const s = getComputedStyle(el);
  const own = s.boxSizing === "border-box" ? [s.height] : [s.height, s.paddingTop, s.paddingBottom, s.borderTopWidth, s.borderBottomWidth];
  return Math.ceil(own.reduce((sum, v) => sum + (Number.parseFloat(v) || 0), 0));
};

/**
 * Keeps a stuck part from covering what is brought into view. The part stays put by its own style, `position: sticky`, and
 * this sets how far from its scroller's edge. `covers` says whether it stays put over the scroll at this size. `told` hears
 * how much it covers, in pixels, or 0. Returns the stop, which gives the scroller back, so a part can hand it to React as
 * its ref: `ref={(el) => (el ? keepClear(el, "top", () => true) : undefined)}`. It works inside a Canvas too.
 */
export function keepClear(el: HTMLElement, side: "top" | "bottom", covers: () => boolean, told?: (px: number) => void): () => void {
  const scroller = scrollerOf(el);
  if (!scroller) return () => undefined;
  const room = side === "top" ? "scrollPaddingTop" : "scrollPaddingBottom";
  const pad = side === "top" ? "paddingTop" : "paddingBottom";
  let was = -1;
  const measure = () => {
    const on = covers();
    el.style[side] = on ? `-${getComputedStyle(scroller)[pad]}` : "";
    // Its laid-out height, not its drawn one: a float grows in from small, and a box measured mid-growth kept too little
    // room. Growing changes nothing the observer hears, so the short room stayed.
    const px = on ? tallOf(el) : 0;
    scroller.style[room] = px ? `${px}px` : "";
    if (px !== was) {
      was = px;
      told?.(px);
    }
  };
  const watch = new ResizeObserver(measure);
  watch.observe(el);
  watch.observe(scroller);
  measure();
  return () => {
    watch.disconnect();
    el.style[side] = "";
    scroller.style[room] = "";
  };
}
