// Where floats go. Pure numbers, so a unit test can hold them. Every box is the float layer's, which is the stage's.
// Snapping follows SUPE's port of Ojo's float window: drag near a side of the stage, a ghost shows where it lands,
// and letting go snaps it there. WX keeps the two sides. Row S2: none of this changes the layout under it.
// Nate's answer to float-dock-word: dock is the bar at the bottom, and nothing else. A float snaps to a side.

export type Box = { width: number; height: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Side = "left" | "right";

/** How near a side the pointer must be to snap there. SUPE's number. */
export const EDGE = 46;
/** The gap a float keeps from the stage's sides. */
export const GAP = 8;
/** The least room a float opens with, to its right and under its top. A wider one moves left once its words are read. */
export const ROOM = 340;
/** The least of a float that stays on the stage when it is moved, so it can always be grabbed again. */
export const GRAB = { w: 120, h: 48 };

/** Which side a pointer at x would snap to, or none. x is measured from the layer's left side. */
export function snapAt(x: number, box: Box): Side | null {
  if (x <= EDGE) return "left";
  if (x >= box.width - EDGE) return "right";
  return null;
}

/** The half of the stage a snapped float takes, its full height. */
export function snapRect(side: Side, box: Box): Rect {
  const w = Math.max(0, box.width / 2 - GAP - GAP / 2);
  const h = Math.max(0, box.height - GAP * 2);
  return { x: side === "left" ? GAP : box.width / 2 + GAP / 2, y: GAP, w, h };
}

/**
 * Where a float opens. Under what opened it, inside the stage. One opened from inside a float sits a step down and
 * right of it, so both can be seen. Opened near the stage's foot, it slides up until it has ROOM under its top, so what
 * it shows, like a channel's line and its box, is in view with no drag. A stage shorter than that gives it all it has.
 */
export function openAt(box: Box, from?: { left: number; bottom: number }, parent?: { x: number; y: number }): { x: number; y: number } {
  let x = GAP * 2;
  let y = GAP * 2;
  if (parent) {
    x = parent.x + GAP * 3;
    y = parent.y + GAP * 3;
  } else if (from) {
    x = from.left;
    y = from.bottom + GAP;
  }
  return {
    x: Math.min(Math.max(x, GAP), Math.max(GAP, box.width - ROOM - GAP)),
    y: Math.min(Math.max(y, GAP), Math.max(GAP, box.height - ROOM - GAP)),
  };
}

/**
 * Step 1.103, row S17: where a float that is as wide as its words is drawn. It keeps the place it opened at while it fits
 * there. Too wide for that, it moves left, and it is never wider than the stage. One a person moved stays where they put it.
 */
export function drawAt(at: { x: number; moved?: boolean | undefined }, w: number, box: Box): { x: number; w: number } {
  if (!box.width) return { x: at.x, w };
  const wide = Math.min(w, Math.max(GRAB.w, box.width - GAP * 2));
  return { x: at.moved ? at.x : Math.min(at.x, Math.max(GAP, box.width - wide - GAP)), w: wide };
}

/** Where a moved float may go: anywhere, so long as enough of it stays on the stage to grab. */
export function moveTo(x: number, y: number, box: Box): { x: number; y: number } {
  return { x: Math.min(Math.max(x, 0), Math.max(0, box.width - GRAB.w)), y: Math.min(Math.max(y, 0), Math.max(0, box.height - GRAB.h)) };
}

/** How tall a float at y may be, so its bottom never goes under the stage's edge. */
export function tallest(y: number, box: Box): number {
  return Math.max(GRAB.h, box.height - y - GAP);
}

// ---------- Row S16: the columns ----------

/** The rail's and the pane's widths. The stage takes the rest. */
export type Columns = { rail: number; pane: number };
export type Limits = { rail: { min: number; max: number }; pane: { min: number; max: number }; stage: number };

/**
 * The floors and ceilings, all from the tokens' own widths, so a look or a spacing never changes them.
 * The stage keeps at least twice the rail's token width. `tucked` is what the pane takes when it is tucked.
 */
export function columnLimits(base: Columns, frame: number, now: Columns, paneOpen: boolean, tucked = 0, sideFloor = 0): Limits {
  const stage = base.rail * 2;
  const railMin = Math.round(base.rail * 0.75);
  // Row S26: while the side column holds a place, it goes no narrower than a phone's width. Its own floor otherwise.
  const paneMin = Math.max(Math.round(base.pane * 0.8), sideFloor);
  const paneNow = paneOpen ? Math.max(now.pane, paneMin) : tucked;
  return {
    rail: { min: railMin, max: Math.max(railMin, Math.min(Math.round(base.rail * 1.6), frame - paneNow - stage)) },
    pane: { min: paneMin, max: Math.max(paneMin, frame - Math.max(now.rail, railMin) - stage) },
    stage,
  };
}

/** Widths held inside their limits. */
export function fitColumns(w: Columns, l: Limits): Columns {
  const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi));
  return { rail: clamp(w.rail, l.rail.min, l.rail.max), pane: clamp(w.pane, l.pane.min, l.pane.max) };
}

// ---------- Row S17: a float resizes by its edges ----------

/** The smallest a float may be: wide enough to read a row, tall enough for its header and one row. */
// Step 1.27: wide enough for the float's own line of words, which Nate's note on keep-open-lines keeps to one line at
// the float's smallest width. The longest, "Stays while it holds words you have not sent", is 218 px under both looks,
// and the header's sides take 26 px more. Two grab widths, 240 px, held 214.
export const FLOAT_MIN = { w: 256, h: GRAB.h * 3 };

export type FloatEdge = "left" | "right" | "bottom";

/**
 * A float's box after one edge is dragged to `asked`, its new width or height. Its floor holds, and it stays on the
 * stage. The left edge keeps the right side where it is.
 */
export function resizeFloat(r: Rect, edge: FloatEdge, asked: number, box: Box): Rect {
  if (edge === "bottom") return { ...r, h: Math.min(Math.max(asked, FLOAT_MIN.h), Math.max(FLOAT_MIN.h, box.height - r.y - GAP)) };
  if (edge === "right") return { ...r, w: Math.min(Math.max(asked, FLOAT_MIN.w), Math.max(FLOAT_MIN.w, box.width - r.x - GAP)) };
  const right = r.x + r.w;
  const w = Math.min(Math.max(asked, FLOAT_MIN.w), Math.max(FLOAT_MIN.w, right - GAP));
  return { ...r, x: right - w, w };
}
