import { useEffect, useRef } from "react";

/**
 * Step 1.26: hold to peek, on a phone. Nate's pick, Dec 7: "Build it, after the frame works". It read: "Its own step,
 * once tap and close are right. Every row it reaches is also reachable by a tap."
 *
 * Hold the rail's corner, or The work's, for a quarter of a second, and its panel opens with a rule around it. Slide to
 * a row, and the row under the finger is marked, in the focus ring's ink, row L3. Let go on a row to go there, and the
 * panel closes. Let go on Settings, or on one of the pane's tabs, and it opens there and stays. Let go anywhere else,
 * and the panel goes back as it was. A hold with no slide does nothing. A tap is unchanged. Nothing slides, row L6.
 * One idea with a desktop's hidden rail, which shows while the pointer is over its button, row S19.
 */
export const HOLD_MS = 260;
/** How far a finger travels before a row is marked, so a hold that wobbles marks nothing. */
export const HOLD_TRAVEL = 28;
/** The rows a hold can reach. Each one is a button a tap reaches too. */
export const HOLD_ROWS = "[data-rail-go], [data-rail-settings], [data-pane-tab], [data-row], [data-output]";
/** The rows that open something inside their panel, so the panel stays. */
const STAYS = "[data-rail-settings], [data-pane-tab]";
const CORNERS = { rail: "[data-phone-rail]", work: "[data-phone-work]" } as const;
const PANELS = { rail: '[data-region="rail"]', work: '[data-region="pane"]' } as const;
const MARK = "wx-show-focus";

export type HoldCorner = keyof typeof CORNERS;
export type HoldWays = Record<HoldCorner, { open: () => void; close: () => void }>;

const cornerOf = (t: EventTarget | null): { corner: HoldCorner; el: HTMLElement } | null => {
  if (!(t instanceof Element)) return null;
  for (const corner of ["rail", "work"] as const) {
    const el = t.closest<HTMLElement>(CORNERS[corner]);
    if (el) return { corner, el };
  }
  return null;
};

/** Hold to peek on a phone's two corners. `ways` opens and closes each corner's panel. */
export function useHoldToPeek(on: boolean, ways: HoldWays) {
  const latest = useRef(ways);
  useEffect(() => {
    latest.current = ways;
  });
  useEffect(() => {
    if (!on) return undefined;
    let timer: number | undefined;
    let held: { corner: HoldCorner; el: HTMLElement; id: number; x: number; y: number; was: boolean; peeking: boolean } | null = null;
    let hot: HTMLElement | null = null;
    const frame = () => document.querySelector<HTMLElement>("[data-wx-shell]");
    const mark = (el: HTMLElement | null) => {
      if (hot === el) return;
      hot?.classList.remove(MARK);
      hot?.removeAttribute("data-hold-at");
      hot = el;
      hot?.classList.add(MARK);
      hot?.setAttribute("data-hold-at", "");
    };
    const end = () => {
      window.clearTimeout(timer);
      mark(null);
      frame()?.removeAttribute("data-holding");
      held = null;
    };
    // The press that ends a peek would also click the corner, which toggles its panel. That one click is dropped, and
    // only that one: the next press takes the drop away, so a quick tap after a peek still works.
    let undrop: (() => void) | null = null;
    const dropClick = (corner: HTMLElement) => {
      const drop = (e: MouseEvent) => {
        if (!(e.target instanceof Node && corner.contains(e.target))) return;
        e.preventDefault();
        e.stopPropagation();
        undrop?.();
      };
      const wait = window.setTimeout(() => undrop?.(), 400);
      undrop = () => {
        window.removeEventListener("click", drop, true);
        window.clearTimeout(wait);
        undrop = null;
      };
      window.addEventListener("click", drop, true);
    };
    const down = (e: PointerEvent) => {
      undrop?.();
      const c = e.button === 0 ? cornerOf(e.target) : null;
      if (!c) return;
      end();
      held = { ...c, id: e.pointerId, x: e.clientX, y: e.clientY, was: c.el.hasAttribute("data-open"), peeking: false };
      try {
        c.el.setPointerCapture(e.pointerId);
      } catch {
        // A pointer that is already gone cannot be held. The tap still works.
      }
      timer = window.setTimeout(() => {
        if (!held) return;
        held.peeking = true;
        frame()?.setAttribute("data-holding", held.corner);
        latest.current[held.corner].open();
      }, HOLD_MS);
    };
    const move = (e: PointerEvent) => {
      if (!held?.peeking || e.pointerId !== held.id) return;
      const far = Math.abs(e.clientX - held.x) + Math.abs(e.clientY - held.y) > HOLD_TRAVEL;
      const row = far ? (document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(HOLD_ROWS) ?? null) : null;
      mark(row?.closest(PANELS[held.corner]) ? row : null);
    };
    const up = (e: PointerEvent) => {
      if (!held || e.pointerId !== held.id) return;
      const h = held;
      const at = hot;
      end();
      // Let go before the hold: a tap, which the corner's own click handles.
      if (!h.peeking) return;
      dropClick(h.el);
      if (at) {
        at.click();
        if (!at.matches(STAYS)) latest.current[h.corner].close();
      } else if (!h.was) latest.current[h.corner].close();
    };
    const cancel = (e: PointerEvent) => {
      if (!held || e.pointerId !== held.id) return;
      const h = held;
      end();
      if (h.peeking && !h.was) latest.current[h.corner].close();
    };
    // A long press on a phone opens WX's menu, row S23, and the browser's own in a field. Not on the corners: a hold
    // there peeks. The menu leaves alone a press already taken.
    const menu = (e: MouseEvent) => {
      if (cornerOf(e.target)) e.preventDefault();
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointermove", move, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", cancel, true);
    document.addEventListener("contextmenu", menu, true);
    return () => {
      end();
      undrop?.();
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointermove", move, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", cancel, true);
      document.removeEventListener("contextmenu", menu, true);
    };
  }, [on]);
}
