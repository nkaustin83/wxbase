import { cx } from "@wxbase/ui";
import { createContext, use } from "react";
import { type Reads, readsNames, readsWays } from "./reads-ways";

export { readAs, type Reads, readsNames, readsWays, saidTwoWays, sectionTwoWays } from "./reads-ways";

// Step 2.49, row L1: Basic or Detail, as it is drawn. One press changes every page, and the choice is one of the person's settings.

/** The way this person reads, and what changes it. A part drawn with no mount around it reads Basic, and has nothing to press. */
export type Reading = { way: Reads; set: ((way: Reads) => void) | null };
export const ReadsContext = createContext<Reading>({ way: "basic", set: null });
export const useReads = (): Reads => use(ReadsContext).way;

/**
 * The two names side by side, under what they change, with the one in force marked. It is drawn once for each thing on the page, and only
 * where that thing is said two ways.
 */
export function BasicOrDetail({ of, className }: { of: string; className?: string }) {
  const { way, set } = use(ReadsContext);
  if (!set) return null;
  return (
    <div role="group" aria-label={`How much it says: ${of}`} data-reads={way} className={cx("flex w-fit rounded-full border border-border-2 p-px text-xs", className)}>
      {readsWays.map((w) => (
        <button key={w} type="button" aria-pressed={w === way} data-reads-way={w} onClick={() => set(w)} className={cx("wx-btn rounded-full px-2 py-px max-desk:min-h-[var(--wx-press-area)] max-desk:px-3", w === way ? "bg-text text-bg" : "text-text-2 hover:text-text")}>
          {readsNames[w]}
        </button>
      ))}
    </div>
  );
}
