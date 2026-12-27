// Places, row S20. Nate on Dec 4: "I definitely want Back and Forward sit in the rail. They step the stage through the
// places I visited in WX." His picks: "Places only." "One history." "Place now, history at 2.3."
// A place is what the stage shows: a layout, and for a Record, which record. Each place has its own address, and the
// browser's history is the line, so the browser's Back, a phone's back gesture, and WX's Back are one Back. Floats,
// folds, tucks, and the tray never add to it, since they never change the place.
import { isPage, type ListSet, type Pointer, Slug } from "@wxbase/contracts";
import { useEffect, useRef, useState } from "react";
import type { FloatItem } from "./floats";
import { type KeptRows, keptRows } from "./list-rows";
import { putSet, sameSet, setInUrl } from "./list-set";
import type { KeyStore } from "./settings";
import { type LayoutId, layouts } from "./shell";

/**
 * Step 2.20: `set` is what a Collection's list is set to. It is part of the place and of its address, so Back, a reload and a link
 * bring it back. It is not a place of its own: changing a filter is no step in Back.
 */
export type Place = { layout: LayoutId; of?: Pointer; set?: ListSet | undefined };

/** One string for a place, the same each time it is read. Row S20's guard 1. */
export const placeKey = (p: Place) => (p.of ? `${p.layout}:${p.of.app}/${p.of.type}/${p.of.id}` : p.layout);

const layoutIds = layouts.map((l) => l.id);
const PAGE = "settings";

/**
 * The place in an address: ?layout=record&of=demo/item/i2. Anything else in the address is left as it is. Step 2.17: so is the
 * word settings, in an app that gives the base no pages. It may use that word for its own. Step 2.20: and so is the word set, in an app
 * whose lists are read whole.
 */
export function placeFromUrl(url: URL, fallback: Place, pages = true, lists = false): Place {
  // Step 2.14: a page of Settings has an address of its own, ?settings=people, as Lines gave its pages.
  const page = pages ? url.searchParams.get(PAGE) : null;
  if (page && Slug.safeParse(page).success) return { layout: "canvas", of: { app: "wx", type: "settings", id: page } };
  const layout = layoutIds.find((l) => l === url.searchParams.get("layout")) ?? fallback.layout;
  const set = lists && layout === "collection" ? setInUrl(url) : undefined;
  const its = set ? { set } : {};
  const of = url.searchParams.get("of");
  const [app, type, ...rest] = (of ?? "").split("/");
  const id = rest.join("/");
  if (app && type && id) return { layout, of: { app, type, id }, ...its };
  return layout === fallback.layout && fallback.of ? { layout, of: fallback.of, ...its } : { layout, ...its };
}
export function urlOf(p: Place, from: URL, pages = true, lists = false): URL {
  const url = new URL(from);
  if (lists) putSet(url, p.layout === "collection" ? p.set : undefined);
  if (p.of && isPage(p.of)) {
    url.searchParams.set(PAGE, p.of.id);
    url.searchParams.delete("layout");
    url.searchParams.delete("of");
    return url;
  }
  if (pages) url.searchParams.delete(PAGE);
  url.searchParams.set("layout", p.layout);
  if (p.of) url.searchParams.set("of", `${p.of.app}/${p.of.type}/${p.of.id}`);
  else url.searchParams.delete("of");
  return url;
}

// Where this tab is in its line. The browser keeps history.state for each entry, through a reload too. How far Forward
// reaches is kept for the tab, so a reload still knows. Step 2.3 saves the whole line with the workspace.
const TOP = "wx.places.top";
type Mark = { at: number };
const markOf = (state: unknown): Mark | null => {
  const wx = state && typeof state === "object" ? (state as { wx?: unknown }).wx : null;
  return wx && typeof wx === "object" && typeof (wx as Mark).at === "number" ? (wx as Mark) : null;
};
/** Step 2.24: whether this tab is at the first page of its line, as a new one is. */
export const atStart = (): boolean => !markOf(window.history.state)?.at;
const withMark = (state: unknown, at: number) => ({ ...(state && typeof state === "object" ? state : {}), wx: { at } });
const topOf = (at: number) => Math.max(at, Number.parseInt(window.sessionStorage.getItem(TOP) ?? "", 10) || 0);

// The places in this tab's line, by where each sits in it, so the place Back goes to can be named. Row S22, Nate's pick
// on Dec 5: "A worded button in the record's header that names where it goes, like Back to the Brief." The browser
// does not say what an earlier entry holds, so the tab keeps its own copy, through a reload too.
// Step 2.11: each with its project, when the app has more than one, since Back goes across a switch too.
const LINE = "wx.places.line";
type Past = Place & { project?: string };
const placeOf = (v: unknown): Past | null => {
  if (!v || typeof v !== "object") return null;
  const { layout, of, project } = v as { layout?: unknown; of?: unknown; project?: unknown };
  const id = layoutIds.find((l) => l === layout);
  if (!id) return null;
  const its = typeof project === "string" ? { project } : {};
  if (!of) return { layout: id, ...its };
  const o = of as Partial<Pointer>;
  return typeof o.app === "string" && typeof o.type === "string" && typeof o.id === "string" ? { layout: id, of: { app: o.app, type: o.type, id: o.id }, ...its } : null;
};
const readLine = (): (Past | null)[] => {
  try {
    const v: unknown = JSON.parse(window.sessionStorage.getItem(LINE) ?? "[]");
    return Array.isArray(v) ? v.map(placeOf) : [];
  } catch {
    return [];
  }
};
/** Writes where a place sits in the line. A new place drops what was ahead of it. Gives back the place behind it. */
function remember(at: number, place: Place, dropAhead: boolean, project: string | undefined): Past | null {
  const line = readLine();
  while (line.length < at) line.push(null);
  const its = project === undefined ? {} : { project };
  line[at] = place.of ? { layout: place.layout, of: { app: place.of.app, type: place.of.type, id: place.of.id }, ...its } : { layout: place.layout, ...its };
  window.sessionStorage.setItem(LINE, JSON.stringify(dropAhead ? line.slice(0, at + 1) : line));
  return at > 0 ? (line[at - 1] ?? null) : null;
}

/**
 * Step 2.11: another project is one step in the same line, so Back returns to the project before, and to the place that was
 * open in it. It drops anything ahead, as a new place does.
 */
export function pushProject(url: URL) {
  const at = (markOf(window.history.state)?.at ?? 0) + 1;
  window.history.pushState(withMark(window.history.state, at), "", url);
  window.sessionStorage.setItem(TOP, String(at));
  window.sessionStorage.setItem(LINE, JSON.stringify(readLine().slice(0, at)));
}

/** Stands between a person and a move, and calls go when they may leave. */
export type Leaving = (go: () => void) => void;
/**
 * Before a place is left, and after one is entered: the app keeps each place as it was left, row S20. And normal, which
 * gives one form to two ways of writing the same place, like a Record with and without its record named.
 * Step 2.11: the project these places are in, and whether an address is in another. A step to one of those is not a place here:
 * the page starts again in that project, and away is told first, so the place is kept as it was.
 * Step 2.14: asks gives what stands before every move the base makes, while the place holds something a person would lose.
 * Step 2.17: pages is false for an app that gives none, so the word settings in its address is its own.
 * Step 2.20: lists is true for an app that answers a page of rows, so its address says what a list is set to. was gives what a place
 * was last set to, so one gone to by its name comes back as it was left.
 */
export type PlaceWatch = { lists?: boolean | undefined; was?: ((key: string) => ListSet | undefined) | undefined; pages?: boolean | undefined; asks?: ((from: Place) => Leaving | undefined) | undefined; leave?: (key: string) => void; enter?: (key: string) => void; normal?: (p: Place) => Place; project?: string | undefined; elsewhere?: (url: URL) => boolean; away?: (key: string) => void };

/**
 * What a place keeps for this tab, row S20: its floats, its open folds, and how far its stage was scrolled. From step
 * 1.19, row F11, the Brief keeps where a person is too: the card they clicked, by its id. Step 2.20: a Collection keeps what its list
 * is set to, how far it was read, and what was ticked.
 */
export type PlaceMemory = { floats: FloatItem[]; folds: string[]; scroll: number; here?: string; list?: KeptRows | undefined };
const empty = (): PlaceMemory => ({ floats: [], folds: [], scroll: 0 });
/** Nate on Dec 5: "Kept for this tab only. A new tab opens the place clean." So the store is the tab's own. */
export function placeMemory(store: KeyStore) {
  const keyOf = (place: string) => `wx.place.${place}`;
  return {
    read(place: string): PlaceMemory {
      try {
        const m = JSON.parse(store.getItem(keyOf(place)) ?? "null") as Partial<PlaceMemory> | null;
        if (!m) return empty();
        return {
          floats: Array.isArray(m.floats) ? m.floats : [],
          folds: Array.isArray(m.folds) ? m.folds.filter((f) => typeof f === "string") : [],
          scroll: typeof m.scroll === "number" ? m.scroll : 0,
          ...(typeof m.here === "string" ? { here: m.here } : {}),
          ...(m.list ? { list: keptRows(m.list) } : {}),
        };
      } catch {
        return empty();
      }
    },
    write(place: string, m: PlaceMemory) {
      store.setItem(keyOf(place), JSON.stringify(m));
    },
  };
}

/** With nothing to ask, a move goes at once. */
export const atOnce: Leaving = (go) => go();

/**
 * The line of places this tab has visited, as the browser's history. go adds a place and drops anything ahead.
 * back and forward step it, the same as the browser's own buttons.
 */
export function usePlaces(fallback: Place, watch: PlaceWatch = {}) {
  const read = () => {
    const p = placeFromUrl(new URL(window.location.href), fallback, watch.pages, watch.lists);
    return watch.normal ? watch.normal(p) : p;
  };
  const [now, setNow] = useState(() => {
    const at = markOf(window.history.state)?.at ?? 0;
    if (!markOf(window.history.state)) window.history.replaceState(withMark(window.history.state, 0), "");
    const place = read();
    return { place, at, top: topOf(at), behind: remember(at, place, false, watch.project) };
  });
  // The place the app is showing, for the handlers below, so each move tells the app once what it left and entered.
  const shown = useRef(placeKey(now.place));
  const move = (key: string) => {
    if (key === shown.current) return;
    watch.leave?.(shown.current);
    watch.enter?.(key);
    shown.current = key;
  };

  useEffect(() => {
    const step = () => {
      if (watch.elsewhere?.(new URL(window.location.href))) {
        watch.away?.(shown.current);
        return;
      }
      const at = markOf(window.history.state)?.at ?? 0;
      const place = read();
      move(placeKey(place));
      setNow({ place, at, top: topOf(at), behind: remember(at, place, false, watch.project) });
    };
    window.addEventListener("popstate", step);
    return () => window.removeEventListener("popstate", step);
  });

  const leaving = watch.asks?.(now.place) ?? atOnce;
  /** `then`: what goes with it, once nothing on this page keeps the person here. */
  const go = (to: Place, then?: () => void) => {
    const plain = watch.normal ? watch.normal(to) : to;
    const key = placeKey(plain);
    if (key === placeKey(now.place)) return then?.();
    const set = plain.set ?? (watch.lists ? watch.was?.(key) : undefined);
    const place = set ? { ...plain, set } : plain;
    leaving(() => {
      const at = now.at + 1;
      window.history.pushState(withMark(window.history.state, at), "", urlOf(place, new URL(window.location.href), watch.pages, watch.lists));
      window.sessionStorage.setItem(TOP, String(at));
      move(placeKey(place));
      setNow({ place, at, top: at, behind: remember(at, place, true, watch.project) });
      then?.();
    });
  };

  /** Step 2.20: sets this place's list. The address says so, and it is the same step in Back. */
  const setList = (set: ListSet) => {
    if (sameSet(set, now.place.set)) return;
    const place = { ...now.place, set };
    window.history.replaceState(window.history.state, "", urlOf(place, new URL(window.location.href), watch.pages, watch.lists));
    setNow({ ...now, place });
  };

  return {
    place: now.place,
    key: placeKey(now.place),
    go,
    setList,
    /** The place Back goes to, when this tab knows it. Null when there is none, or when the line began before this. */
    behind: now.at > 0 ? now.behind : null,
    canBack: now.at > 0,
    canForward: now.at < now.top,
    back: () => leaving(() => window.history.back()),
    forward: () => leaving(() => window.history.forward()),
  };
}
export type Places = ReturnType<typeof usePlaces>;
