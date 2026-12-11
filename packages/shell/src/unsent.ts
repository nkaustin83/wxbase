// Words a person typed and has not sent. Row S7a, Nate's pick of Dec 7 on Keep open: "Say it, protect my words". The
// choice read: "A float holding unsent words is never replaced." His ruling adds: "the words are never thrown away".
// They are kept by the float they belong to and the box they were typed in, and a box that opens again starts with
// them. Sending them, or emptying the box, lets them go.
// Step 1.28, his answer on unsent-cross: "Protect my words means a reload too. A phone reloads a tab whenever it wants.
// Keep unsent words on the device, for each person, until I send them or empty the box." So the page names where a
// person's words live on the device, and each change is kept there. Nothing here leaves the device.
// Step 1.31, his answer on unsent-new-tab: "A line in the rail. It is the drafts list every mail and chat tool has.
// Under Current work, shown only while words wait. Each place is a row. A press opens it with my words in its box." So
// what each float is comes with its words, for the rail to name it and open it again, in a new tab too.
import { Ref } from "@wxbase/contracts";
import { useSyncExternalStore } from "react";
import type { KeyStore } from "./settings";

/** One place where words wait: a float, or the ask box, with what it is, its boxes, and their words. */
export type UnsentPlace = { key: string; ref: Ref | null; boxes: readonly string[]; words: string };

const kept = new Map<string, string>();
/** What each float is, by its key. Kept on the device only for a float that holds words. */
const named = new Map<string, Ref>();
const heard = new Set<() => void>();
let version = 0;
let places: readonly UnsentPlace[] = [];
const floatOf = (key: string) => key.slice(0, key.lastIndexOf("#"));
const boxOf = (key: string) => key.slice(key.lastIndexOf("#") + 1);
const placesNow = (): UnsentPlace[] => {
  const by = new Map<string, { boxes: string[]; words: string[] }>();
  for (const [k, w] of kept) {
    const p = by.get(floatOf(k)) ?? { boxes: [], words: [] };
    p.boxes.push(boxOf(k));
    p.words.push(w.trim());
    // Kept words are in the order they last changed, so a place moves to the end each time one of its boxes comes up.
    by.delete(floatOf(k));
    by.set(floatOf(k), p);
  }
  // Newest first, as a mail tool's drafts list.
  return [...by].reverse().map(([key, p]) => ({ key, ref: named.get(key) ?? null, boxes: p.boxes, words: p.words.join(" ") }));
};
const tell = () => {
  version += 1;
  places = placesNow();
  for (const f of heard) f();
};

/** Where the words live on the device: a store and a key, one for each person. None: for the visit only. */
let home: { store: KeyStore; key: string } | null = null;
const save = () => {
  if (!home) return;
  // A browser that refuses storage keeps the words for the visit, as before.
  try {
    const of = Object.fromEntries([...named].filter(([k]) => holdsUnsent(k)));
    if (kept.size) home.store.setItem(home.key, JSON.stringify({ words: Object.fromEntries(kept), of }));
    else home.store.removeItem(home.key);
  } catch {
    // Kept for the visit.
  }
};
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** Reads what is kept. Step 1.28 kept the words alone; from step 1.31 they come with what each float is. */
const load = (h: { store: KeyStore; key: string }): { words: Map<string, string>; of: Map<string, Ref> } => {
  const words = new Map<string, string>();
  const of = new Map<string, Ref>();
  try {
    const v: unknown = JSON.parse(h.store.getItem(h.key) ?? "{}");
    if (!isRecord(v)) return { words, of };
    for (const [k, w] of Object.entries(isRecord(v.words) ? v.words : v)) if (typeof w === "string" && w.trim()) words.set(k, w);
    if (isRecord(v.of))
      for (const [k, r] of Object.entries(v.of)) {
        const ok = Ref.safeParse(r);
        if (ok.success) of.set(k, ok.data);
      }
  } catch {
    // Nothing kept that can be read.
  }
  return { words, of };
};

/**
 * Says where a person's unsent words live on the device, and brings back what is kept there. The page calls it before
 * it draws, and again for another person, whose words are their own. Null keeps words for the visit only.
 */
export function keepUnsentAt(store: KeyStore | null, key = "") {
  kept.clear();
  named.clear();
  home = store ? { store, key } : null;
  if (home) readHome(home);
  tell();
}
const readHome = (h: { store: KeyStore; key: string }) => {
  const { words, of } = load(h);
  for (const [k, w] of words) kept.set(k, w);
  for (const [k, r] of of) named.set(k, r);
};

/**
 * Another tab kept or let go of words where this person's live. This tab reads them again, so that neither tab writes
 * over the other's words. What each float is, as this tab knows it, stays.
 */
export function keptElsewhere(key: string | null) {
  if (!home || key !== home.key) return;
  kept.clear();
  readHome(home);
  tell();
}

/** A float's key, as the floats name it: app, type, and id. */
export const floatKeyOf = (r: { app: string; type: string; id: string }) => `${r.app}/${r.type}/${r.id}`;
/** One box in one float, like a channel's box or a note's comment box. */
export const unsentKey = (floatKey: string, box: string) => `${floatKey}#${box}`;
/**
 * Step 1.31: the ask box keeps its words too, though it is no float. It is never named, so the rail has no row for it:
 * Nate's answer on unsent-rail-words, "The box is always on screen and shows its own words, in a new tab too."
 */
const ASK_PLACE = "wx/ask/box";
export const ASK_WORDS = unsentKey(ASK_PLACE, "words");

/**
 * Says what a float is, by its key, so the rail can name it and open it again. The floats say it for each one open. It
 * is kept on the device only while the float holds words.
 */
export function nameUnsent(floatKey: string, ref: Ref) {
  const had = named.get(floatKey);
  if (had && JSON.stringify(had) === JSON.stringify(ref)) return;
  named.set(floatKey, ref);
  if (!holdsUnsent(floatKey)) return;
  save();
  tell();
}

/** The words kept for a box, or none. */
export const unsentOf = (key: string): string => kept.get(key) ?? "";

/** Keeps what a box holds now. Words that are only spaces are not words, so the box lets them go. */
export function keepUnsent(key: string, words: string) {
  const had = kept.get(key);
  if (words.trim()) {
    if (had === words) return;
    // Step 1.31: taken out and put back, so the words that changed last come last, and the rail lists them first.
    kept.delete(key);
    kept.set(key, words);
  } else {
    if (had === undefined) return;
    kept.delete(key);
  }
  save();
  tell();
}

/** Whether a float, by its key, holds words in any of its boxes that were not sent. */
export const holdsUnsent = (floatKey: string): boolean => [...kept.keys()].some((k) => k.startsWith(`${floatKey}#`));

/** Lets every box's words go, here and where they are kept. For a test. */
export function forgetUnsent() {
  if (!kept.size) return;
  kept.clear();
  save();
  tell();
}

const watch = (f: () => void) => {
  heard.add(f);
  return () => heard.delete(f);
};
/** A number that changes whenever any box's words are kept or let go, so a float can say whether it holds some. */
export const useUnsentVersion = (): number => useSyncExternalStore(watch, () => version, () => version);
/** Step 1.31: every place where words wait, the one changed last first. A new list after each change. */
export const unsentPlaces = (): readonly UnsentPlace[] => places;
export const useUnsentPlaces = (): readonly UnsentPlace[] => useSyncExternalStore(watch, unsentPlaces, unsentPlaces);
