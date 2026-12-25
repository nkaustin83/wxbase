// Step 2.13, rows F5, F9 and S14. The app says its feed changed, and the page reads it again. From the order of Dec 24: "A card
// a person is reading does not move under them." So the cards in view stay where they are, in the order they stood. What is new
// goes over them, where it is out of sight, or under them. A card the app no longer sends stays while it is in view, and says so.
// Once a person moves on, by a scroll, another place or another window, the cards take the app's own order.
import type { Card, Feed } from "@wxbase/contracts";
import type { BriefMarks } from "./brief";

/** Where one thing was on the screen, by its name there, and what had the focus. */
export type Spot = { id: string; top: number; focus: HTMLElement | null };
/** What a person sees of the Brief: the names of the things on the screen, top to bottom. */
export type Sight = {
  ids: readonly string[];
  spot: Spot | null;
  /** Whether what is new may go over them all: there is nothing in view over the first one that it would push away. */
  over: boolean;
  /** The outlined card, when it is one of them. */
  start: string | null;
};
/** The cards that stay where they are, as they were, with their marks then. */
export type Calm = Sight & { cards: readonly Card[]; marks: BriefMarks };

/** The Brief's own scroller, wherever the Brief is: the stage, the side while it is traded, or beside the chat. */
function scroller(): HTMLElement | null {
  let el = document.querySelector<HTMLElement>("[data-hello]")?.parentElement ?? null;
  while (el && !["auto", "scroll"].includes(getComputedStyle(el).overflowY)) el = el.parentElement;
  return el;
}
const nameOf = (el: HTMLElement) => el.dataset["glide"] ?? el.dataset["filed"] ?? "";
const things = (within: HTMLElement) => [...within.querySelectorAll<HTMLElement>("[data-glide], [data-filed]")];
/** A gap between two cards, and a little more. */
const GAP = 24;

/**
 * What is on the screen now. The spot is the thing a person is at: the one with the focus, else the one under the pointer, else
 * the first whose top shows. With `away`, nobody is reading: nothing is held, and a page left at its top stays at its top.
 */
export function inSight(away = false): Sight {
  const none = { ids: [], spot: null, over: true, start: null };
  const box = scroller();
  if (!box) return none;
  const edge = box.getBoundingClientRect();
  const all = things(box).map((el) => ({ el, at: el.getBoundingClientRect() }));
  const seen = all.filter(({ at }) => at.height > 0 && at.bottom > edge.top + 1 && at.top < edge.bottom - 1);
  const first = seen[0];
  if (!first) return none;
  const focus = document.activeElement instanceof HTMLElement && box.contains(document.activeElement) ? document.activeElement : null;
  const at = seen.find(({ el }) => el.contains(focus)) ?? seen.find(({ el }) => el.matches(":hover")) ?? seen.find((s) => s.at.top >= edge.top) ?? first;
  const spot = { id: nameOf(at.el), top: at.at.top, focus };
  if (away) return { ...none, spot: box.scrollTop < 1 ? null : spot };
  return {
    ids: seen.map(({ el }) => nameOf(el)),
    spot,
    over: all[0]?.el !== first.el || first.at.top - edge.top < GAP,
    start: nameOf(seen.find(({ el }) => el.dataset["current"] !== undefined)?.el ?? document.createElement("i")) || null,
  };
}

/** Scrolls so that the thing is where it was, and gives it back the focus if its place in the page was changed. */
export function keepSpot(spot: Spot | null | undefined) {
  const box = spot && scroller();
  const el = box && things(box).find((t) => nameOf(t) === spot.id);
  if (!box || !el) return;
  const moved = el.getBoundingClientRect().top - spot.top;
  if (Math.abs(moved) >= 0.5) box.scrollTop += moved;
  if (spot.focus && spot.focus.isConnected && document.activeElement === document.body) spot.focus.focus({ preventScroll: true });
}

/** The cards that stay, from the feed on the screen and those that stayed before, in the order they are seen. */
export const holdOf = (sight: Sight, feed: Feed, before: Calm | null, marks: BriefMarks): Calm => {
  const left = goneOf(feed.cards, before);
  return { ...sight, cards: sight.ids.flatMap((id) => feed.cards.find((c) => c.id === id) ?? left.find((c) => c.id === id) ?? []), marks: marksOf(marks, before, left) };
};

/** The cards that stay though the app no longer sends them. */
const goneOf = (cards: readonly Card[], calm: Calm | null | undefined): readonly Card[] => {
  const sent = new Set(cards.map((c) => c.id));
  return calm ? calm.cards.filter((c) => !sent.has(c.id)) : [];
};
/** A person's marks, with those of the cards that stay as they were: a receipt is still a receipt after the app takes its card. */
function marksOf(marks: BriefMarks, calm: Calm | null | undefined, gone: readonly Card[]): BriefMarks {
  if (!calm || !gone.length) return marks;
  const add = <T,>(now: Readonly<Record<string, T>>, was: Readonly<Record<string, T>>) => ({ ...Object.fromEntries(gone.flatMap((c) => (was[c.id] === undefined ? [] : [[c.id, was[c.id] as T]]))), ...now });
  return { ...marks, done: add(marks.done, calm.marks.done), later: add(marks.later, calm.marks.later), changed: add(marks.changed, calm.marks.changed) };
}

/** What the Brief draws: every card of the feed by its rank, with the ones that stay though they are gone, and the marks. */
export function calmly(feed: Feed, marks: BriefMarks, calm: Calm | null | undefined): { cards: Card[]; gone: ReadonlySet<string>; marks: BriefMarks } {
  const gone = goneOf(feed.cards, calm);
  return { cards: [...feed.cards, ...gone].sort((a, b) => a.rank - b.rank), gone: new Set(gone.map((c) => c.id)), marks: marksOf(marks, calm, gone) };
}

/** One list with the things in view where they stood. The rest keep their order, over them or under them. */
export function inPlace<T>(list: readonly T[], idOf: (x: T) => string, calm: Calm | null | undefined): T[] {
  const stood = calm ? calm.ids.flatMap((id) => list.filter((x) => idOf(x) === id)) : [];
  const first = stood[0];
  if (!calm || first === undefined) return [...list];
  const from = list.indexOf(first);
  const rest = list.filter((x) => !stood.includes(x));
  const over = (x: T) => calm.over && list.indexOf(x) < from;
  return [...rest.filter(over), ...stood, ...rest.filter((x) => !over(x))];
}
