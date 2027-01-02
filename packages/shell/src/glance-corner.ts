import { createContext } from "react";

// Step 2.60, rows S4 and S14. Nate on a Flow too narrow for its steps side by side, Dec 30: "The By step/By time toggle needs to be on the
// glance strip up on the right corner - same spot when the glance fold is expanded."

/** The right corner of the glance strip, for the switch of the layout under it. Null on a phone, and where the strip is not over the stage. */
export const GlanceCorner = createContext<HTMLElement | null>(null);

/** The strip's words go round the corner when something is in it. */
export const ROUND_THE_CORNER =
  "has-[[data-glance-corner]:not(:empty)]:[&_[data-glance-folded]]:before:float-right has-[[data-glance-corner]:not(:empty)]:[&_[data-glance-folded]]:before:h-4 has-[[data-glance-corner]:not(:empty)]:[&_[data-glance-folded]]:before:w-[calc(var(--wx-space-7)*3)] has-[[data-glance-corner]:not(:empty)]:[&_[data-glance-folded]]:before:content-['']";
