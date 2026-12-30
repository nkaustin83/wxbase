import type { Flow } from "@wxbase/contracts";
import { type FocusEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FlowStore } from "./flow-store";
import { type FlowTimes, flowTimes, moments, type Shown } from "./flow-time";
import { glider } from "./glide";
import type { FlowWay } from "./settings";
import { usePlay } from "./time-handle";
import type { FlowOpens } from "./flow-drawn";

// Step 2.56: what a Flow's page holds while a person is on it: the time shown, a play, and the item they are on. The wide drawing and the
// narrow one share it, so a window that is made narrow stays at the same time and in the same play.

/** The address says the time shown once a hand has rested this long. A browser refuses an address that changes a hundred times. */
const SETTLES_MS = 250;

export type FlowReads = {
  store: FlowStore;
  /** The place's name, for a screen reader. */
  name: string;
  /** What it says when nothing is in it, in the app's words. */
  empty?: string | undefined;
  /** The time in the address, or null for now, and what changes it. */
  time: number | null;
  onTime: (t: Shown) => void;
  way: FlowWay;
  onWay: (way: FlowWay) => void;
  /** When this person was last here, or null when nobody knows. */
  seen: number | null;
  onOpen: FlowOpens;
};
export type Drawn = FlowReads & { flow: Flow; f: FlowTimes; further: "none" | "reading" | "failed"; t: FlowTime };

/** One of the drawing's own rows, by what is inside it. */
export const itemOf = (el: Element | null) => el?.closest<HTMLElement>("[data-flow-item]") ?? null;
export const rowIn = (item: Element | null | undefined) => item?.querySelector<HTMLElement>("[data-row]") ?? null;
const itemsIn = (step: Element | undefined) => [...(step?.querySelectorAll<HTMLElement>("[data-flow-item]") ?? [])];
const rowsOf = (box: HTMLElement | null) => [...(box?.querySelectorAll<HTMLElement>("[data-flow-item] [data-row]") ?? [])];
export const rowNamed = (box: HTMLElement | null, id: string) => rowIn(box?.querySelector(`[data-flow-item="${CSS.escape(id)}"]`));
export function goToRow(row: HTMLElement | null | undefined) {
  row?.scrollIntoView({ block: "nearest", inline: "nearest" });
  row?.focus({ preventScroll: true });
}
/** Up and down move inside a step, and left and right go to the next step that holds something. Null: the key is not one of these. */
export function nextItem(box: HTMLElement, from: HTMLElement, key: string): HTMLElement | null | undefined {
  const steps = [...box.querySelectorAll("[data-flow-step]")].filter((s) => itemsIn(s).length);
  const step = steps.findIndex((s) => s.contains(from));
  const here = itemsIn(steps[step]);
  const at = here.indexOf(from);
  if (key === "ArrowDown" || key === "ArrowUp") return here[at + (key === "ArrowDown" ? 1 : -1)];
  if (key === "Home" || key === "End") return key === "Home" ? here[0] : here.at(-1);
  if (key !== "ArrowRight" && key !== "ArrowLeft") return null;
  const there = itemsIn(steps[step + (key === "ArrowRight" ? 1 : -1)]);
  return there[Math.min(at, there.length - 1)];
}

export const changesSince = (f: FlowTimes, t: number) => f.items.reduce((n, i) => n + i.times.filter((x) => x > t).length, 0);
/** When this person was last here, if anything changed since, or if nobody can tell yet. */
export const missedSince = (f: FlowTimes, seen: number | null) => (seen !== null && (seen < f.from || changesSince(f, seen) > 0) ? seen : null);

/**
 * The drawing on the page: what moves in it glides, and the item a person is on keeps the focus when it is drawn anew in another step. Tab
 * goes in once, to that item or to the first. One for each Flow on the page, with no React in it.
 */
function flowHand() {
  let el: HTMLDivElement | null = null;
  let held: { id: string; n: number } | null = null;
  const glides = [glider("data-flow-item"), glider("data-map-item")];
  return {
    el: () => el,
    into(box: HTMLDivElement | null) {
      el = box;
    },
    /** Before a change. */
    from() {
      for (const g of glides) g.from(el);
    },
    /** After it is drawn, and before it is seen. */
    settle() {
      for (const g of glides) g.to(el);
      const rows = rowsOf(el);
      const was = held;
      const mine = was ? (rows.find((r) => itemOf(r)?.dataset["flowItem"] === was.id) ?? rows[Math.min(was.n, rows.length - 1)]) : undefined;
      if (mine && document.activeElement === document.body) mine.focus({ preventScroll: true });
      const stop = mine ?? rows[0];
      for (const r of rows) if (r.tabIndex !== (r === stop ? 0 : -1)) r.tabIndex = r === stop ? 0 : -1;
    },
    /** The item that got the focus is the one Tab comes back to. */
    hold(e: FocusEvent) {
      const item = itemOf(e.target);
      const row = rowIn(item);
      held = item && row ? { id: item.dataset["flowItem"] ?? "", n: rowsOf(el).indexOf(row) } : null;
      if (!row) return;
      for (const r of el?.querySelectorAll<HTMLElement>('[data-row]:not([tabindex="-1"])') ?? []) r.tabIndex = -1;
      row.tabIndex = 0;
    },
    letGo() {
      held = null;
    },
    /** What is drawn next takes the focus at its first item, since what a person pressed goes with what was there. */
    toFirst() {
      held = { id: "", n: 0 };
    },
  };
}

export function useFlowTime(f: FlowTimes, { store, time, onTime }: Pick<FlowReads, "store" | "time" | "onTime">) {
  const [at, setAt] = useState<Shown>(time);
  /** From when what moved says so: the start of the last play, or null once the person is done with it. Undefined: they have not begun. */
  const [since, setSince] = useState<number | null | undefined>(undefined);
  /** Which of the two plays went last, so its own button stops it. */
  const [plays, setPlays] = useState<"missed" | "all" | null>(null);
  const [hand] = useState(flowHand);

  // Never before what the app sent, and what is past its end is now.
  const shown: Shown = at === null || at >= f.now ? null : Math.max(at, f.from);
  const move = (to: Shown) => {
    hand.from();
    setAt(to);
  };
  const { playing, start: playOn, stop } = usePlay(move);
  const go = (to: Shown) => {
    stop();
    setSince(null);
    move(to);
  };
  const start = (which: "missed" | "all", from: number) => {
    const fresh = store.now().flow;
    if (!fresh) return;
    const times = flowTimes(fresh);
    const first = Math.max(from, times.from);
    setSince(first);
    setPlays(which);
    playOn(moments(times.changes, first));
    move(first);
  };
  // What was before this answer is asked for once, and then it plays from there.
  const playMissed = (from: number) => (from < f.from ? void store.further(new Date(from).toISOString()).then(() => start("missed", from)) : start("missed", from));

  // What the app changed while a person looks on glides to its place too.
  useEffect(() => store.watch(hand.from), [store, hand]);
  // A link may name a time from before this answer. It is asked for once.
  const [asked] = useState(time);
  useEffect(() => {
    if (asked !== null && asked < Date.parse(store.now().flow?.from ?? "")) void store.further(new Date(asked).toISOString());
  }, [asked, store]);
  const tell = useRef(onTime);
  useEffect(() => {
    tell.current = onTime;
  });
  useEffect(() => {
    if (playing) return undefined;
    const t = setTimeout(() => tell.current(shown), SETTLES_MS);
    return () => clearTimeout(t);
  }, [shown, playing]);

  return { shown, since, done: () => setSince(null), go, playing, plays, playAll: () => start("all", f.from), playMissed, stop, hand };
}
export type FlowTime = ReturnType<typeof useFlowTime>;

/** After each change of what is drawn, which `place` says in words. */
export function useDrawn(hand: FlowTime["hand"], place: string) {
  useLayoutEffect(() => hand.settle(), [hand, place]);
}
