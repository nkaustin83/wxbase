// Step 2.24, rows S8 and S20: where a person was last, so a new tab and another device can offer it. Nate's picks, Dec 26: "Open
// clean, and offer it" and "The last place, and the last 20".
//
// Each device has one entry, which only it writes, so two devices never write over each other. An entry goes 90 days after its last
// place. A place keeps the name it had then. When a person goes there, the place answers for itself.
import { isPage, KEPT_GONE_DAYS, type KeptKind, ListSet, type ListSet as Set_, Pointer } from "@wxbase/contracts";
import type { Bit } from "./kept-book";
import { layersOf, type Place, placeKey } from "./places";
import type { KeyStore } from "./settings";
import { layouts } from "./shell";

/** One place a person was on: when, its name then, and what was open beside it. */
export type Visited = Place & {
  at: string;
  name: string;
  /** The project it is in, in an app that has them. */
  project?: string;
  /** The run the person followed there, and whether the work stood open. */
  run?: string;
  work?: true;
  /** Step 2.52: when they left it, for a Flow. `at` is when they came, and one may look for hours. */
  left?: string;
};
/** One device's places, newest first. */
export type Visit = { phone?: true; places: Visited[] };
/** Each device's, by its own mark. */
export type Visits = Record<string, Visit>;

export const VISIT_PLACES = 20;
const GONE_MS = KEPT_GONE_DAYS * 86_400_000;
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown, most: number): string | undefined => (typeof v === "string" && v.length > 0 && v.length <= most ? v : undefined);

function visited(v: unknown): Visited | null {
  if (!isRecord(v)) return null;
  const layout = layouts.find((l) => l.id === v["layout"])?.id;
  const at = text(v["at"], 40);
  const name = text(v["name"], 600);
  if (!layout || !at || Number.isNaN(Date.parse(at)) || !name) return null;
  const of = v["of"] === undefined ? undefined : Pointer.safeParse(v["of"]);
  if (of && !of.success) return null;
  const set = v["set"] === undefined ? undefined : ListSet.safeParse(v["set"]);
  const open = layersOf(v["open"]);
  const project = text(v["project"], 600);
  const run = text(v["run"], 600);
  const left = text(v["left"], 40);
  return {
    at,
    name,
    layout,
    ...(of ? { of: of.data } : {}),
    ...(set?.success ? { set: set.data } : {}),
    ...(open.length ? { open } : {}),
    ...(project ? { project } : {}),
    ...(run ? { run } : {}),
    ...(v["work"] === true ? { work: true as const } : {}),
    ...(left && !Number.isNaN(Date.parse(left)) ? { left } : {}),
  };
}
/** A device's entry, read back. A place it cannot read is left out, and an entry with none left is no entry. */
export function visitOf(v: unknown): Visit | null {
  if (!isRecord(v) || !Array.isArray(v["places"])) return null;
  const places = v["places"].map(visited).filter((p) => p !== null).slice(0, VISIT_PLACES);
  return places.length ? { ...(v["phone"] === true ? { phone: true as const } : {}), places } : null;
}

export const visitsKey = (user: string) => `wx.visits.${user}`;
export function visitsStore(store: KeyStore) {
  return {
    read(user: string): Visits {
      try {
        const v: unknown = JSON.parse(store.getItem(visitsKey(user)) ?? "{}");
        if (!isRecord(v)) return {};
        return Object.fromEntries(Object.entries(v).flatMap(([id, x]) => { const visit = visitOf(x); return visit ? [[id, visit]] : []; }));
      } catch {
        return {};
      }
    },
    write(user: string, v: Visits) {
      try {
        store.setItem(visitsKey(user), JSON.stringify(v));
      } catch {
        // No room on the device. The page goes on, and the next tab offers what was kept last.
      }
    },
  };
}
/** The entries a person's visits are made of, one for each device. */
export const visitsPart = {
  kinds: ["visit"] as readonly KeptKind[],
  reads: (b: Bit) => visitOf(b.value) !== null,
  split: (v: Visits): Bit[] => Object.entries(v).map(([key, value]) => ({ kind: "visit" as const, key, value })),
  join: (bits: readonly Bit[]): Visits => Object.fromEntries(bits.flatMap((b) => { const visit = visitOf(b.value); return visit ? [[b.key, visit]] : []; })),
};

/** A place's own name among all: its project, and what it shows. */
export const visitKey = (p: Place & { project?: string | undefined }): string => JSON.stringify([p.project ?? "", placeKey(p)]);
const lastOf = (v: Visit): number => Date.parse(v.places[0]?.at ?? "") || 0;

/** A clock that is wrong by more than this is not followed. */
const CLOCK_MS = 86_400_000;
/**
 * This device was just on a place. It goes first, once. What another device kept goes 90 days after its last place. A device whose clock
 * runs ahead would be the newest for as long as that, so a visit made after one of its own is stamped after it.
 */
export function withVisit(all: Visits, device: string, phone: boolean, now: Visited): Visits {
  const key = visitKey(now);
  const was = all[device]?.places ?? [];
  const at = Date.parse(now.at);
  const rest = Object.entries(all).filter(([id, v]) => id !== device && at - lastOf(v) <= GONE_MS);
  const newest = Math.max(...rest.map(([, v]) => lastOf(v)).filter((t) => t - at < CLOCK_MS), 0);
  const here = newest < at ? now : { ...now, at: new Date(newest + 1).toISOString() };
  return { ...Object.fromEntries(rest), [device]: { ...(phone ? { phone: true as const } : {}), places: [here, ...was.filter((p) => visitKey(p) !== key)].slice(0, VISIT_PLACES) } };
}
/** Step 2.52: this device just left a place. One it does not keep stays unkept. */
export function withLeft(all: Visits, device: string, key: string, left: string): Visits {
  const mine = all[device];
  if (!mine?.places.some((p) => visitKey(p) === key)) return all;
  return { ...all, [device]: { ...mine, places: mine.places.map((p) => (visitKey(p) === key ? { ...p, left } : p)) } };
}
/** When this person was last on a place, and no later than `now`: on this device, or on every other one. Null when nobody knows. */
export function lastSeen(all: Visits, key: string, now: number, device: string, others = false): number | null {
  const times = Object.entries(all)
    .filter(([id]) => (id !== device) === others)
    .flatMap(([, v]) => v.places.filter((p) => visitKey(p) === key).map((p) => Date.parse(p.left ?? p.at)))
    .filter((t) => t <= now);
  return times.length ? Math.max(...times) : null;
}

/** What a visitor left on this device joins the person's own as they sign in, newest first, each place once. */
export function joinedVisits(own: Visits, theirs: Visits): Visits {
  const all = { ...own };
  for (const [device, v] of Object.entries(theirs)) {
    const seen = new Set<string>();
    const places = [...v.places, ...(own[device]?.places ?? [])]
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .filter((p) => !seen.has(visitKey(p)) && seen.add(visitKey(p)))
      .slice(0, VISIT_PLACES);
    all[device] = { ...v, places };
  }
  return all;
}

/** A place as it is offered: with the device it was on. */
export type LastPlace = Visited & { device: string; phone: boolean };
/** The last places, from every device, newest first, each once. `may`: which of them this page can open. */
export function lastPlaces(all: Visits, now: number, most = VISIT_PLACES, may: (p: LastPlace) => boolean = () => true): LastPlace[] {
  const seen = new Set<string>();
  return Object.entries(all)
    .filter(([, v]) => now - lastOf(v) <= GONE_MS)
    .flatMap(([device, v]) => v.places.map((p) => ({ ...p, device, phone: v.phone === true })))
    .filter(may)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .filter((p) => {
      const key = visitKey(p);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, most);
}

/**
 * Which device, as a person says it. Nothing for the one they are on. A second one of the same kind may be a second browser on the same
 * machine, and a page cannot tell, so it says only what is sure.
 */
export const onDevice = (p: Pick<LastPlace, "device" | "phone">, here: { device: string; phone: boolean }): string =>
  p.device === here.device ? "" : p.phone ? (here.phone ? "in another browser" : "on your phone") : here.phone ? "on your computer" : "in another browser";

const some = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"} ago`;
/** How long ago, in words. A clock that runs ahead says just now, and never a time to come. */
export function agoWords(at: string | number, now: number, justNow = "just now"): string {
  const s = Math.floor((now - (typeof at === "number" ? at : Date.parse(at))) / 1000);
  if (!(s >= 60)) return justNow;
  if (s < 3600) return some(Math.floor(s / 60), "minute");
  if (s < 86_400) return some(Math.floor(s / 3600), "hour");
  return some(Math.floor(s / 86_400), "day");
}

type Here = { device: string; phone: boolean };
/**
 * What the offer says after the place's name: "You were on The March order, on your phone, 10 minutes ago." The name stands out, so it
 * is drawn on its own. One may end in a number, so a comma parts it from the time. `project`: the one it is in, when that is another.
 */
export const offerRest = (p: LastPlace, here: Here, now: number, project?: string | null): string => `, ${[project ? `in ${project}` : "", onDevice(p, here), agoWords(p.at, now)].filter(Boolean).join(", ")}.`;
/** The line under one of the last places, in Find: "On your phone, 10 minutes ago". */
export function lastWordsOf(p: LastPlace, here: Here, now: number, project?: string | null): string {
  const words = [project ? `in ${project}` : "", onDevice(p, here), agoWords(p.at, now)].filter(Boolean).join(", ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The place to offer: the newest one of all, and no other. None when that is where the page is, when it is the first page the app
 * opens on, which this is, when the page cannot open it, or when the person closed the offer of this very visit.
 */
export function toOffer(all: Visits, here: Place & { project?: string | undefined }, closed: string | null, now: number, may?: (p: LastPlace) => boolean): LastPlace | null {
  const last = lastPlaces(all, now, 1)[0];
  if (!last || (may && !may(last)) || visitKey(last) === visitKey(here) || closedMark(last) === closed) return null;
  return last;
}
/** The visit an offer was of, so one that was closed is not offered again. */
export const closedMark = (p: LastPlace): string => `${p.device} ${p.at}`;

/**
 * Whether an address names what it opens. A tab opened on one is there because the person meant it. The words for a page of Settings and
 * for what a list is set to are the base's only in an app that has those. In another they are the app's own.
 */
export const namesPlace = (url: URL, has: { pages: boolean; lists: boolean }): boolean =>
  ["layout", "of", ...(has.lists ? ["set"] : []), ...(has.pages ? ["settings"] : [])].some((k) => url.searchParams.has(k));
/** The place a visit goes to. */
export const placeOfVisit = (p: Visited): Place => ({ layout: p.layout, ...(p.of ? { of: p.of } : {}), ...(p.set ? { set: p.set as Set_ } : {}), ...(p.open ? { open: p.open } : {}) });
/** A page of Settings is where a person set something, not where they left their work. */
export const isWork = (p: Place): boolean => !(p.of && isPage(p.of));
