import { createContext, type ReactNode, use } from "react";
import { createPortal } from "react-dom";
import type { StripWay } from "./settings";

/**
 * The strip: a phone's second row, under its top row, that stays put while the page scrolls. Nate's Dec 7 handoff: "Three
 * rows stay put: the top row, the strip, and the bottom row." The shell owns the row. A layout puts what it has there,
 * like the Brief's index, row F11. On a desktop there is no slot, and a layout draws its own.
 */
export const StripSlot = createContext<HTMLElement | null>(null);

/** The strip's row, when the shell has one: a phone. */
export const useStripSlot = (): HTMLElement | null => use(StripSlot);

/** Draws its children in the strip's row, when there is one, and nowhere otherwise. None draws nothing there. */
export function OnStrip({ children }: { children: ReactNode }) {
  const slot = use(StripSlot);
  const { way } = use(StripWays);
  return slot && way !== "none" ? createPortal(children, slot) : null;
}

/**
 * The strip's room, while what fills it is still being read. Step 1.101, row S14: a phone's strip came with its cards, and
 * pushed the glance and the stage down a row. As tall as a record's strip and Channels' filters.
 */
export const StripRoom = () => (
  <OnStrip>
    <div aria-hidden="true" data-strip-room="" className="h-[calc(var(--wx-space-6)+var(--wx-space-2)+var(--wx-line))] border-b border-border" />
  </OnStrip>
);

/**
 * The strip's way, from the person's settings, row L1, and how to change it. Nate on Dec 7: "strip, count (current),
 * none." The shell passes it down to what draws a strip: the Brief's index, Channels' filters, and a record's sections.
 */
export const StripWays = createContext<{ way: StripWay; onWay?: ((way: StripWay) => void) | undefined }>({ way: "strip" });
export const useStripWay = (): StripWay => use(StripWays).way;

/**
 * Step 2.31, row S14: whether the stage scrolls as one page. His pick on phone-report, Dec 27, for a record on a phone. The shell
 * says it, so a record is never drawn for one way inside the other.
 */
export const StageScrolls = createContext(false);

/**
 * Step 1.25: a desktop's door to the filter icon's menu, on a place with filters. A phone's door is the icon in its top
 * row. Planning's lean, asked as desktop-filter-place: the Brief puts it at the head of its list.
 */
export const FilterDoor = createContext<{ on: boolean; opened: boolean; open: () => void; close: () => void; strip: boolean; body?: ReactNode } | null>(null);
export const useFilterDoor = () => use(FilterDoor);
