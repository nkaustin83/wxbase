import { Menu } from "@base-ui/react/menu";
import { Fragment } from "react";

/** One thing a menu offers. A line sits above it when it is set apart from the rest. */
export type MenuItem = { label: string; onSelect: () => void; disabled?: boolean; apart?: boolean };

export type PointMenuProps = {
  /** Where it opens, on the screen. Null while it is shut. */
  at: { x: number; y: number } | null;
  /** What a reader hears it called, like "The menu for The March order". */
  label: string;
  items: readonly MenuItem[];
  onClose: () => void;
  /** Where focus goes when it shuts, like the row it was opened on, read as it shuts. Null: what had focus before. */
  back?: () => HTMLElement | null;
};

/**
 * A menu at a point, for right click. Row S23. Base UI gives it the menu's keys: the arrows move, Enter picks, Esc
 * shuts it and only it, and a letter jumps to an item. It is not modal, so a right click elsewhere opens the next one.
 * It appears at once, the way a menu does, with no motion.
 */
export function PointMenu({ at, label, items, onClose, back }: PointMenuProps) {
  // The point, as the box the menu is placed against. Read when the menu places itself.
  const anchor = at ? { getBoundingClientRect: () => DOMRect.fromRect({ x: at.x, y: at.y, width: 0, height: 0 }) } : null;
  return (
    <Menu.Root
      open={at !== null}
      modal={false}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Menu.Portal>
        <Menu.Positioner anchor={anchor} side="bottom" align="start" sideOffset={2} collisionPadding={8} className="z-60 outline-none">
          <Menu.Popup
            aria-label={label}
            data-wx-menu=""
            finalFocus={back ? () => back() ?? true : true}
            className="grid min-w-[calc(var(--wx-space-7)*4)] rounded-lg border border-border-2 bg-surface py-1 text-sm text-text shadow-lifted outline-none"
          >
            {items.map((it) => (
              <Fragment key={it.label}>
                {it.apart ? <Menu.Separator className="my-1 h-px bg-border" /> : null}
                <Menu.Item
                  disabled={it.disabled ?? false}
                  onClick={it.onSelect}
                  data-wx-menu-item=""
                  className="cursor-default px-3 py-1 outline-none select-none data-disabled:text-text-2 data-highlighted:bg-bg-2"
                >
                  {it.label}
                </Menu.Item>
              </Fragment>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
