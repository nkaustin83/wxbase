import { type RefObject, useLayoutEffect, useState } from "react";
import { FLOAT_MIN } from "./geometry";

// How wide a float opens. Step 1.103, row S17. Nate, Dec 22: "have the floats open at the correct size that keeps all
// sentences on their own lines." It was seven of the largest spacing step, so it knew nothing of its words, and under
// compact it was 224 px, narrower than the floor a person can drag it to.

/** Lines of running words, like a channel's, take the most a float may. Anything else takes what its longest line needs. */
export type Holds = "words" | "talk";

/**
 * How wide an element is with every line of its words on one line, from a float's floor to the most it may be. The styles
 * under [data-fitting] in shell.css do the asking. They are on and off again before the page is drawn.
 */
export function widthOf(el: HTMLElement, holds: Holds): number {
  el.dataset["fitting"] = holds;
  const w = Math.ceil(el.getBoundingClientRect().width);
  delete el.dataset["fitting"];
  return Math.max(FLOAT_MIN.w, w);
}

/**
 * The width an element's words need, read before it is drawn. `showing` names what it shows: when that changes it
 * may grow, and it never shrinks under a person's hand. A new look, a new spacing, or a font that arrives is read afresh.
 */
export function useFitWidth(box: RefObject<HTMLElement | null>, showing: string, holds: Holds): number | undefined {
  const [fit, setFit] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const read = (grow: boolean) => {
      const el = box.current;
      if (!el) return;
      const w = widthOf(el, holds);
      setFit((was) => (grow && was !== undefined ? Math.max(was, w) : w));
    };
    read(true);
    const afresh = () => read(false);
    const page = new MutationObserver(afresh);
    page.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-spacing"] });
    document.fonts.addEventListener("loadingdone", afresh);
    return () => {
      page.disconnect();
      document.fonts.removeEventListener("loadingdone", afresh);
    };
  }, [box, showing, holds]);
  return fit;
}
