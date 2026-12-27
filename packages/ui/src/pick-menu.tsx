import { Menu } from "@base-ui/react/menu";
import { type ReactNode, type Ref, useEffect, useState } from "react";
import { cx } from "./cx";

/** One thing to pick. `more` is a second line under its name, when it needs one. */
export type PickOption = { id: string; name: string; more?: string | undefined };

export type PickMenuProps = {
  /** What the button says: what is picked now. */
  children: ReactNode;
  /** What a reader hears the button called, like "North yard. Switch project". It starts with the words on the button. */
  label: string;
  /** What a reader hears the list called, like "Projects". */
  title: string;
  options: readonly PickOption[];
  value: string;
  onPick: (id: string) => void;
  className?: string | undefined;
  /** Step 2.22: in a form, the button's own id, for its label, its field, and what is said about it. */
  id?: string | undefined;
  "data-field"?: string | undefined;
  "aria-describedby"?: string | undefined;
  "aria-invalid"?: boolean | undefined;
  /** The button itself, for focus. */
  button?: Ref<HTMLButtonElement> | undefined;
};

/**
 * Step 2.11: a button that opens a list to pick one from, like the rail's projects. Base UI gives it the menu's keys: the
 * arrows move, Enter picks, Esc shuts it and only it, and a letter jumps to a name. The one picked now has a mark, so it is
 * never told by color alone. In the list a name is never cut: it takes more lines on a narrow screen. A long list scrolls, with
 * a shade at the end that has more. The button is one line, so give it short words for a long name.
 */
export function PickMenu({ children, label, title, options, value, onPick, className, button, ...field }: PickMenuProps) {
  const [open, setOpen] = useState(false);
  // While it is open, Esc is the list's. It is marked as heard on the window, before the page's own listeners on the document,
  // so a phone's rail, or a float under the list, stays open. Base UI then shuts the list.
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") e.preventDefault();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [open]);
  return (
    <Menu.Root modal={false} open={open} onOpenChange={setOpen}>
      <Menu.Trigger {...field} ref={button} type="button" data-wx-pick="" aria-label={label} className={cx("wx-btn flex min-w-0 items-center gap-1 text-left", className)}>
        <span className="min-w-0 truncate">{children}</span>
        <span aria-hidden="true" className="shrink-0">
          ▾
        </span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="start" sideOffset={4} collisionPadding={8} className="z-60 outline-none">
          <Menu.Popup aria-label={title} data-wx-pick-list="" className="max-h-(--available-height) max-w-(--available-width) wx-more min-w-(--anchor-width) overflow-y-auto rounded-lg border border-border-2 bg-surface py-1 text-sm text-text shadow-lifted outline-none">
            <Menu.RadioGroup value={value} onValueChange={(v: string) => onPick(v)}>
              {options.map((o) => (
                <Menu.RadioItem key={o.id} value={o.id} closeOnClick data-wx-pick-item={o.id} className="grid cursor-default grid-cols-[1rem_minmax(0,1fr)] gap-x-2 px-3 py-1 outline-none select-none data-highlighted:bg-bg-2">
                  <span aria-hidden="true">{o.id === value ? "✓" : ""}</span>
                  <span className="grid min-w-0">
                    <span className={cx("text-pretty wrap-anywhere", o.id === value && "font-label")}>{o.name}</span>
                    {o.more ? <span className="text-xs wrap-anywhere text-text-2">{o.more}</span> : null}
                  </span>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
