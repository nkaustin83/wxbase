import { type RefObject, useLayoutEffect } from "react";

/** Every thousandth of the box, so a move of a small part of a px is heard. */
const EACH_BIT = Array.from({ length: 1001 }, (_, i) => i / 1000);

/**
 * Step 1.39, Lines' door missing item 7: puts an element's box on a whole device pixel at every pixel ratio.
 *
 * A mark drawn on an 8 by 8 grid is sharp only when its box starts on a whole device pixel. Layout alone cannot promise
 * that: what sits above the box sets its place, often to a fraction, and at a ratio of 1.25 a whole device pixel is a
 * multiple of 0.8 px. So this measures the box and moves it, in layout, by the fraction left over, never as much as one device
 * pixel. It measures again when the page's size, the ratio, the look, the spacing, the fonts, or the box's own row change,
 * when a transition or an animation ends, and whenever the box's own spot on the screen moves, by any amount, at any time.
 * `then` runs after each placing, for what has to be drawn again with it.
 *
 * The spot. Measured Dec 8: on a phone the rail is a sheet that stands on the bottom row, so a row anywhere in it that
 * grows or shrinks moves the mark, though no size this watched changed. A row at the rail's foot that grew 0.3 px a
 * second after the page settled left the mark at 899.596 device px for good. So after each placing, an intersection
 * observer is fitted to the box exactly. Any move of the box changes how much of it is inside, and the box is placed
 * again. It is how Floating UI notices that an anchor moved. Nothing is polled, and nothing runs while the box is still.
 *
 * Step 1.78: that last part was not so from 0.3.2 to 0.7.6. The bounds lose their part of a px, so at most ratios above 1
 * the box was never whole inside them, and it was placed and drawn again in every frame for good, about 60 times a second.
 * So was one scrolled out of sight, at any ratio. Now it is placed again only when it is somewhere else, by its own numbers.
 */
export function useWholePixel(ref: RefObject<HTMLElement | null>, then?: () => void) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const place = () => {
      const ratio = window.devicePixelRatio || 1;
      // A relative offset moves the box in layout, so the browser's own snapping when it paints agrees with it. A
      // transform would move the ink after that snapping, off the pixel again.
      el.style.position = "";
      el.style.left = "";
      el.style.top = "";
      const r = el.getBoundingClientRect();
      const nudge = (v: number) => (Math.round(v * ratio) - v * ratio) / ratio;
      const x = nudge(r.left);
      const y = nudge(r.top);
      if (Math.abs(x) >= 0.001 || Math.abs(y) >= 0.001) {
        el.style.position = "relative";
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      }
      then?.();
    };
    // The box's spot, watched: an observer whose bounds are the box itself, in whole px, since an engine drops the rest of a
    // px there. It says so each time the box covers more or less of them. Only a box that is somewhere else is placed again:
    // one cut by a whole px, or scrolled out of sight, is not whole inside, and has not moved.
    let spot: IntersectionObserver | null = null;
    const watchSpot = () => {
      spot?.disconnect();
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const page = document.documentElement;
      const [top, right, bottom, left] = [r.top, r.right, r.bottom, r.left].map(Math.floor) as [number, number, number, number];
      spot = new IntersectionObserver(
        () => {
          const now = el.getBoundingClientRect();
          if (Math.abs(now.top - r.top) > 0.01 || Math.abs(now.left - r.left) > 0.01) soon();
        },
        { root: document, rootMargin: `${-top}px ${right - page.clientWidth}px ${bottom - page.clientHeight}px ${-left}px`, threshold: EACH_BIT },
      );
      spot.observe(el);
    };
    const placed = () => {
      place();
      watchSpot();
    };
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(placed);
    };
    placed();

    const sizes = new ResizeObserver(soon);
    sizes.observe(document.documentElement);
    sizes.observe(el);
    if (el.parentElement) sizes.observe(el.parentElement);
    const settings = new MutationObserver(soon);
    settings.observe(document.documentElement, { attributes: true });
    let ratioQuery: MediaQueryList | null = null;
    const onRatio = () => {
      soon();
      watchRatio();
    };
    const watchRatio = () => {
      ratioQuery?.removeEventListener("change", onRatio);
      ratioQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      ratioQuery.addEventListener("change", onRatio);
    };
    watchRatio();
    window.addEventListener("resize", soon);
    document.addEventListener("transitionend", soon, true);
    document.addEventListener("animationend", soon, true);
    document.fonts?.addEventListener("loadingdone", soon);
    return () => {
      cancelAnimationFrame(frame);
      spot?.disconnect();
      sizes.disconnect();
      settings.disconnect();
      ratioQuery?.removeEventListener("change", onRatio);
      window.removeEventListener("resize", soon);
      document.removeEventListener("transitionend", soon, true);
      document.removeEventListener("animationend", soon, true);
      document.fonts?.removeEventListener("loadingdone", soon);
    };
  }, [ref, then]);
}
