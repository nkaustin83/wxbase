import { cx } from "@wxbase/ui";
import { type ReactNode, use } from "react";
import { StripWayChoice } from "./settings-panel";
import { StripWays } from "./strip";

/**
 * The filter icon's menu, in its two forms. Step 1.24: on a phone it rises from the bottom. Step 1.27, Nate's note on
 * desktop-filter-place: on a desktop it opens under its door, "as wide as its pills need, so I watch the list change as
 * I pick." Both hold the same parts: the strip's three ways, where there is a strip, then the place's own filters.
 */
export function FilterMenu({ strip, body, onDone, className }: { strip: boolean; body?: ReactNode; onDone: () => void; className?: string }) {
  const way = use(StripWays);
  return (
    <section role="dialog" aria-label={body ? "Filter and sort" : "The strip"} data-filter-menu="" className={cx("grid grid-rows-[auto_minmax(0,1fr)] border-border-2 bg-bg shadow-lifted", className)}>
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <h2 className="m-0 min-w-0 flex-1 text-sm font-label">{body ? "Filter and sort" : "The strip"}</h2>
        <button type="button" data-filter-done="" onClick={onDone} className="wx-btn rounded-sm bg-[color-mix(in_srgb,currentColor_7%,transparent)] px-2 py-px text-sm">
          Done
        </button>
      </header>
      <div className="grid content-start gap-4 overflow-y-auto p-3">
        {/* Step 1.25: the strip's ways matter where there is a strip, so a wide stage leaves them out. */}
        {strip && way.onWay ? (
          <div data-strip-ways="" className="@wide:hidden">
            <StripWayChoice label={body ? "The strip" : "Show it as"} value={way.way} onChange={way.onWay} />
          </div>
        ) : null}
        {body}
      </div>
    </section>
  );
}
