import { Collapsible } from "@base-ui/react/collapsible";
import { createContext, type ReactNode, use, useState } from "react";

export type FoldProps = {
  /** What the closed fold says, like "Show the work". */
  label: string;
  /** What the open fold says, like "Hide the work". */
  openLabel: string;
  defaultOpen?: boolean;
  /** Set it to open or close the fold from outside, like an index entry that opens its section. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Row S20: a name for this fold, so a place it is in can bring it back open, as it was left. */
  keep?: string;
  /** Step 2.65: what stands at the far end of the fold's own line, like a button for all that is in it. */
  beside?: ReactNode;
  /** Step 2.65: what stands under that line whether the fold is open or not, like what was just done to all of it. Row F4. */
  under?: ReactNode;
  children: ReactNode;
};

/** Which named folds are open in the place on screen. The app gives each place its own, row S20. */
export type FoldMemory = { isOpen: (id: string) => boolean | undefined; set: (id: string, open: boolean) => void };
export const FoldKeep = createContext<FoldMemory | null>(null);

/** A fold memory for one place at a time: load a place's open folds, and read them back to keep. */
export function foldMemory(): FoldMemory & { opened: () => string[]; load: (ids: readonly string[]) => void } {
  const open = new Map<string, boolean>();
  return {
    isOpen: (id) => open.get(id),
    set: (id, o) => void open.set(id, o),
    opened: () => [...open].filter(([, o]) => o).map(([id]) => id),
    load: (ids) => {
      open.clear();
      for (const id of ids) open.set(id, true);
    },
  };
}

/**
 * The one fold. Row S5: every bit of progressive disclosure in WX is this, used the same way.
 * Row F4: a warning, a block, an outside effect, or the verb never goes inside it. A lint and a lab case check that.
 * It opens and closes in a short ease out, and not at all under reduced motion. Row L6.
 */
export function Fold({ label, openLabel, defaultOpen = false, open: shown, onOpenChange, keep, beside, under, children }: FoldProps) {
  const memory = use(FoldKeep);
  const [own, setOwn] = useState(() => (keep ? memory?.isOpen(keep) : undefined) ?? defaultOpen);
  const open = shown ?? own;
  const change = (next: boolean) => {
    setOwn(next);
    if (keep) memory?.set(keep, next);
    onOpenChange?.(next);
  };
  // Row S21, Nate on Dec 5: "The fold gets a mark that says it opens in place." No line: a small triangle that turns.
  const trigger = (
    <Collapsible.Trigger className="wx-btn wx-fold-mark w-fit max-desk:min-h-[var(--wx-press-area)] text-sm text-text-2 hover:text-text">
      {open ? openLabel : label}
    </Collapsible.Trigger>
  );
  return (
    <Collapsible.Root open={open} onOpenChange={change} className="grid gap-2" data-wx-fold="">
      {beside ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {trigger}
          {beside}
        </div>
      ) : (
        trigger
      )}
      {under}
      <Collapsible.Panel className="wx-fold-panel" data-wx-fold-panel="">
        {children}
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
