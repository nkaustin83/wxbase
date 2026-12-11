import { Tooltip } from "@base-ui/react/tooltip";
import type { ReactElement } from "react";

/**
 * A few words that show when a control is pointed at or has focus. Base UI gives it its clock and its keys. The
 * control keeps its own words: a tip adds to them, and never stands in for them.
 */
export function Tip({ says, children }: { says: string; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="bottom" sideOffset={4} collisionPadding={8} className="z-60">
          <Tooltip.Popup data-wx-tip="" className="rounded-sm bg-text px-2 py-1 text-xs text-bg shadow-lifted">
            {says}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
