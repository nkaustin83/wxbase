// A part that stays put while the rest scrolls covers what scrolls under it: the Brief's strip of circles on a narrow
// stage, and a channel's box at a float's foot. Two rules keep it from hiding anything. It sits flush with its
// scroller's edge, so nothing peeks past it through the scroller's padding. And the scroller keeps that much room clear
// for whatever is brought into view: a click on a circle, a found line, or the keyboard's next stop. Rows F11 and S7e.

const scrollerOf = (el: HTMLElement): HTMLElement | null => {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === "auto" || o === "scroll") return p;
  }
  return null;
};

/**
 * Keeps a stuck part from covering what is brought into view. `covers` says whether it stays put over the scroll at
 * this size. `told` hears how much it covers, in pixels, or 0. Returns the stop, which gives the scroller back.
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
    const px = on ? Math.ceil(Number.parseFloat(getComputedStyle(el).height) || 0) : 0;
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
