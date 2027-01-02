// Settings, kept per user. Row L1: a look, light or dark, and spacing. Step 1.12.
// They are kept on the device, under each user's own key. Nothing here talks to a network.
import { Annotation, type Ref } from "@wxbase/contracts";
import { type Reads, readsWays } from "./reads-ways";
import { lookIds, type Mode, modes, type Spacing, spacings } from "@wxbase/tokens";

/** Where things are kept. The browser's localStorage is one. A test passes a Map. */
export type KeyStore = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };

/**
 * How the strip shows a place's index. Nate on Dec 7: "The strip toggle needs to actually have 3 options: strip, count
 * (current), none." His pick for a new person: "Strip". Planning's lean, asked as strip-way: it is a fourth setting, one
 * for every place, kept with the other three.
 */
export type StripWay = "strip" | "count" | "none";
export const stripWays: readonly StripWay[] = ["strip", "count", "none"];

/**
 * Step 1.49, Lines' door 8: a mode that follows the system. Light, dark, or the system's, which follows the device's own
 * light and dark as it changes. The page shows the mode `modeShown` gives.
 */
export type ModeSetting = Mode | "system";
export const modeSettings: readonly ModeSetting[] = [...modes, "system"];
/** The mode the page shows: the person's pick, or the device's while they follow the system. */
export const modeShown = (mode: ModeSetting, systemDark: boolean): Mode => (mode === "system" ? (systemDark ? "dark" : "light") : mode);

/**
 * Step 1.72, row A8: the key a person holds to talk, from anywhere in the page. Nate's ruling, Dec 20: "Each person can
 * change it in the settings." None turns it off. What each one is, and why this one is first, is in mic-keys.ts.
 */
export type MicKeyId = "ctrl-shift-space" | "ctrl-space" | "f8" | "none";
export const micKeyIds: readonly MicKeyId[] = ["ctrl-shift-space", "ctrl-space", "f8", "none"];

/** Step 2.49, row L1: `reads` is Basic or Detail, for an app that says things two ways. A new person starts at Basic. */
export type Settings = { look: string; mode: ModeSetting; spacing: Spacing; strip: StripWay; mic: MicKeyId; reads: Reads };
/** The base's own: a person it has not seen starts here, unless the app gives its own, as AppMount's `defaults`. */
export const defaultSettings: Settings = { look: lookIds[0] ?? "vanilla", mode: "light", spacing: "comfortable", strip: "strip", mic: "ctrl-shift-space", reads: "basic" };
export const spacingIds = Object.keys(spacings) as Spacing[];

/** One user's key. A user is named by a plain id, like "ana". */
export const settingsKey = (user: string) => `wx.settings.${user}`;

/**
 * Settings as kept, read back. Anything that is not a known look, mode, or spacing falls back to the default for it.
 * `ids` are the looks there are: the base's, or a lookSet with the app's own.
 */
export function parseSettings(raw: unknown, ids: readonly string[] = lookIds, fallback: Settings = defaultSettings): Settings {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
  return {
    look: pick(r["look"], ids, fallback.look),
    mode: pick(r["mode"], modeSettings, fallback.mode),
    spacing: pick(r["spacing"], spacingIds, fallback.spacing),
    strip: pick(r["strip"], stripWays, fallback.strip),
    mic: pick(r["mic"], micKeyIds, fallback.mic),
    reads: pick(r["reads"], readsWays, fallback.reads),
  };
}

/** Each user's settings, on the device. A user with none kept gets the defaults: vanilla, light, comfortable. `ids` as parseSettings. */
/** A person's settings on the device. `fallback` is where a person not seen yet starts: the app's, or the base's. */
export function settingsStore(store: KeyStore, ids: readonly string[] = lookIds, fallback: Settings = defaultSettings) {
  return {
    read(user: string): Settings {
      const kept = store.getItem(settingsKey(user));
      if (!kept) return fallback;
      try {
        return parseSettings(JSON.parse(kept), ids, fallback);
      } catch {
        return fallback;
      }
    },
    write(user: string, s: Settings) {
      store.setItem(settingsKey(user), JSON.stringify(parseSettings(s, ids, fallback)));
    },
    /** Step 2.45: keeps the mode alone. What this person never set stays unset, so the app's own start still holds for it. */
    keepMode(user: string, mode: ModeSetting) {
      let kept: Record<string, unknown> = {};
      try {
        const raw: unknown = JSON.parse(store.getItem(settingsKey(user)) ?? "{}");
        if (raw && typeof raw === "object") kept = raw as Record<string, unknown>;
      } catch {
        // What is kept can't be read, so nothing of it is lost.
      }
      if (kept["mode"] !== mode) store.setItem(settingsKey(user), JSON.stringify({ ...kept, mode }));
    },
    forget(user: string) {
      store.removeItem(settingsKey(user));
    },
  };
}

/** The rail's and the pane's widths, in pixels. The stage takes the rest. Row S16. */
export type Widths = { rail: number; pane: number };

const widthsKeyOf = (user: string) => `wx.widths.${user}`;

/**
 * Each person's column widths, on the device, beside their settings. Row S16, Dec 4: "Each person's widths are kept on
 * the device." A person with none kept gets null, and the shell uses the tokens' widths. Nothing here talks to a network.
 */
export function widthsStore(store: KeyStore) {
  return {
    read(user: string): Widths | null {
      try {
        const kept = JSON.parse(store.getItem(widthsKeyOf(user)) ?? "null") as Partial<Widths> | null;
        const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
        return kept && ok(kept.rail) && ok(kept.pane) ? { rail: kept.rail, pane: kept.pane } : null;
      } catch {
        return null;
      }
    },
    write(user: string, w: Widths) {
      store.setItem(widthsKeyOf(user), JSON.stringify({ rail: Math.round(w.rail), pane: Math.round(w.pane) }));
    },
    forget(user: string) {
      store.removeItem(widthsKeyOf(user));
    },
  };
}

const railKeyOf = (user: string) => `wx.rail.${user}`;

/** Row S19: whether each person's rail shows, on the device. Open until they hide it. */
export function railStore(store: KeyStore) {
  return {
    read: (user: string): boolean => store.getItem(railKeyOf(user)) !== "hidden",
    write: (user: string, open: boolean) => store.setItem(railKeyOf(user), open ? "open" : "hidden"),
  };
}

const tradeKeyOf = (user: string) => `wx.trade.${user}`;
/**
 * Row S26, Nate's pick: "A button that remembers." Where the work opens, kept for each person on this device: at the
 * side, or in the middle. Row A1: a new person starts with the work at the side.
 */
export function tradeStore(store: KeyStore) {
  return {
    read: (user: string): boolean => store.getItem(tradeKeyOf(user)) === "middle",
    write: (user: string, middle: boolean) => store.setItem(tradeKeyOf(user), middle ? "middle" : "side"),
  };
}

const glanceKeyOf = (user: string) => `wx.glance.${user}`;
/** Row S4, Dec 5: the glance's open or folded, kept for each person on this device. Folded until they open it. */
export function glanceStore(store: KeyStore) {
  return {
    read: (user: string): boolean => store.getItem(glanceKeyOf(user)) === "open",
    write: (user: string, open: boolean) => store.setItem(glanceKeyOf(user), open ? "open" : "folded"),
  };
}

/** Step 2.51, Nate's pick on flow-swap, Dec 29: "Yes, a small switch on the Flow". Which drawing a wide screen shows, for each person on this device. */
export type FlowWay = "step" | "time";
const flowKeyOf = (user: string) => `wx.flow.${user}`;
export function flowWayStore(store: KeyStore) {
  return {
    read: (user: string): FlowWay => (store.getItem(flowKeyOf(user)) === "time" ? "time" : "step"),
    write: (user: string, way: FlowWay) => store.setItem(flowKeyOf(user), way),
  };
}

/**
 * Step 2.65, item 102: whether Needs you shows one thing at a time, for each person on this device. Null until they pick: then it is the
 * app's own start. What was picked holds, whatever the app says later.
 */
const oneKeyOf = (user: string) => `wx.one.${user}`;
export function oneStore(store: KeyStore) {
  return {
    read: (user: string): boolean | null => ({ one: true, all: false })[store.getItem(oneKeyOf(user)) ?? ""] ?? null,
    write: (user: string, one: boolean) => store.setItem(oneKeyOf(user), one ? "one" : "all"),
  };
}

/** The room a part took when it was last drawn, by its name and how wide it was. */
export type HeldRooms = { read: (at: string) => number | undefined; write: (at: string, height: number) => void };
const roomsKeyOf = (user: string) => `wx.rooms.${user}`;
/** The widths kept, newest first: a phone both ways up, and a few windows. */
const ROOMS_KEPT = 12;
/** Step 2.15, row S14: the room the glance took, for each person on this device. It is a size on a screen, so it goes nowhere. */
export function roomsStore(store: KeyStore, user: string): HeldRooms {
  const all = (): [string, number][] => {
    try {
      const v = JSON.parse(store.getItem(roomsKeyOf(user)) ?? "[]") as unknown;
      return Array.isArray(v) ? v.filter((r): r is [string, number] => Array.isArray(r) && typeof r[0] === "string" && typeof r[1] === "number" && r[1] > 0) : [];
    } catch {
      return [];
    }
  };
  const read = (at: string) => all().find(([k]) => k === at)?.[1];
  return {
    read,
    write: (at, height) => {
      if (height > 0 && read(at) !== height) store.setItem(roomsKeyOf(user), JSON.stringify([[at, height], ...all().filter(([k]) => k !== at)].slice(0, ROOMS_KEPT)));
    },
  };
}

/** A list of what a person picked, in the order they picked it, on this device. */
const refsStore = (store: KeyStore, keyOf: (user: string) => string) => {
  const read = (user: string): Ref[] => {
    try {
      const v = JSON.parse(store.getItem(keyOf(user)) ?? "[]") as unknown;
      return Array.isArray(v) ? v.filter((r): r is Ref => !!r && typeof r === "object" && typeof (r as Ref).id === "string" && typeof (r as Ref).label === "string") : [];
    } catch {
      return [];
    }
  };
  return {
    read,
    write: (user: string, refs: readonly Ref[]) => store.setItem(keyOf(user), JSON.stringify(refs)),
  };
};

export const pinsKey = (user: string) => `wx.pins.${user}`;
/** Row S7a: what a person pinned to the rail. */
export const pinsStore = (store: KeyStore) => refsStore(store, pinsKey);

export const trayKey = (user: string) => `wx.tray.${user}`;
/** Step 2.12, row S8, Nate's pick of Dec 23: "What I kept, and the tray". What a person put in the tray, for the agent to look at. */
export const trayStore = (store: KeyStore) => refsStore(store, trayKey);

export const notesKey = (user: string) => `wx.notes.${user}`;

/**
 * Row S7b, from step 1.18: a person has an id. A note kept before then names its maker by name only. It is kept under
 * its maker's own key, so that key is their id.
 */
const withMakerId = (n: unknown, user: string): unknown => {
  if (!n || typeof n !== "object") return n;
  const by = (n as { by?: unknown }).by;
  if (!by || typeof by !== "object" || (by as { kind?: unknown }).kind !== "person" || "id" in by) return n;
  return { ...n, by: { ...by, id: user } };
};

/** Row S25: a person's notes, kept on this device until an app signs a person in. One that is not in the contract is dropped. */
export function notesStore(store: KeyStore) {
  return {
    read: (user: string): Annotation[] => {
      try {
        const v = JSON.parse(store.getItem(notesKey(user)) ?? "[]") as unknown;
        return Array.isArray(v)
          ? v.flatMap((n) => {
              const r = Annotation.safeParse(withMakerId(n, user));
              return r.success ? [r.data] : [];
            })
          : [];
      } catch {
        return [];
      }
    },
    write: (user: string, notes: readonly Annotation[]) => store.setItem(notesKey(user), JSON.stringify(notes.map((n) => Annotation.parse(n)))),
  };
}

/** A Map that acts as a store, for tests and for a page with no storage. */
export function memoryStore(): KeyStore & { keys(): string[] } {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}
