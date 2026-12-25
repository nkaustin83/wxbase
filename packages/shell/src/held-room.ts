// Step 2.15, row S14 and Lines' door 34. "The folded glance holds one line while its figures are read, and Lines' sentence
// takes two or three on a phone." Only a page that has drawn the figures knows the room they take, so each drawing keeps
// it on this device, by how wide it was, and the next one holds it from the first frame. A first visit, or a width not
// seen before, holds what it always did.
import { type RefObject, useLayoutEffect } from "react";
import type { HeldRooms } from "./settings";

/** How wide its words may run. It says how many lines they take, whatever the screen, the rail or the spacing. */
const across = (el: HTMLElement): number => {
  const s = getComputedStyle(el);
  return Math.round(el.clientWidth - Number.parseFloat(s.paddingLeft) - Number.parseFloat(s.paddingRight));
};

/** The least room it takes. None gives it back to what it holds. */
const hold = (el: HTMLElement, room?: number) => el.style.setProperty("min-height", room ? `${room}px` : null);

/** Holds the room a part took last time while it is read, and keeps the room it takes once it is drawn. */
export function useHeldRoom(box: RefObject<HTMLElement | null>, part: string, reading: boolean, rooms: HeldRooms | undefined) {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !rooms) return;
    if (reading) {
      const room = rooms.read(`${part}.${across(el)}`);
      if (!room) return;
      hold(el, room);
      return () => hold(el);
    }
    // Drawn: a new width, a new spacing, new figures or a font that arrives changes its room, and it is kept again.
    const keep = () => rooms.write(`${part}.${across(el)}`, Math.round(el.getBoundingClientRect().height * 100) / 100);
    const watch = new ResizeObserver(keep);
    watch.observe(el);
    return () => watch.disconnect();
  }, [box, part, reading, rooms]);
}
