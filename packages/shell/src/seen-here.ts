import { useEffect, useState } from "react";
import type { KeyStore } from "./settings";
import { lastSeen, type Visits, withLeft } from "./visits";

// Step 2.52, rows S8 and S20: when this person was last on the Flow they are looking at, for Play what I missed. It is read as they come,
// before this visit is written over the last one, and it is held for the tab, since a reload is no new visit.

/** One who is back within this long never left. It is the same visit, so what they missed is still to be played. */
export const SAME_VISIT_MS = 10 * 60_000;
type Held = Record<string, { own: number | null }>;
const heldKey = (user: string) => `wx.seen.${user}`;
/** What the tab holds for each Flow it was on. */
function heldStore(tab: KeyStore, user: string) {
  const read = (): Held => {
    try {
      const v: unknown = JSON.parse(tab.getItem(heldKey(user)) ?? "{}");
      return v && typeof v === "object" ? (v as Held) : {};
    } catch {
      return {};
    }
  };
  return {
    of: (key: string): number | null | undefined => {
      const own = read()[key]?.own;
      return typeof own === "number" || own === null ? own : undefined;
    },
    keep(key: string, own: number | null) {
      try {
        tab.setItem(heldKey(user), JSON.stringify({ ...read(), [key]: { own } }));
      } catch {
        // No room in the tab. A reload starts a new visit.
      }
    },
  };
}

/** Where this visit counts from: this device's last one, or the one before it when they are only just back. */
export const countsFrom = (last: number | null, held: number | null | undefined, now: number): number | null => (held !== undefined && last !== null && now - last < SAME_VISIT_MS ? held : last);

type SeenOptions = { key: string | null; visits: Visits; read: () => Visits; change: (make: (now: Visits) => Visits) => void; device: string; tab: KeyStore; user: string };
/** `key`: the Flow on the stage, as a visit names it, or null on any other place. */
export function useSeenHere({ key, visits, read, change, device, tab, user }: SeenOptions): number | null {
  const [came, setCame] = useState<{ key: string; own: number | null; at: number } | null>(null);
  useEffect(() => {
    if (!key) return undefined;
    const held = heldStore(tab, user);
    const come = () => {
      const now = Date.now();
      const own = countsFrom(lastSeen(read(), key, now, device), held.of(key), now);
      held.keep(key, own);
      setCame({ key, own, at: now });
    };
    const leave = () => change((all) => withLeft(all, device, key, new Date().toISOString()));
    const turned = () => (document.visibilityState === "visible" ? come() : leave());
    come();
    document.addEventListener("visibilitychange", turned, true);
    window.addEventListener("pagehide", leave, true);
    return () => {
      document.removeEventListener("visibilitychange", turned, true);
      window.removeEventListener("pagehide", leave, true);
      leave();
    };
  }, [key, read, change, device, tab, user]);
  if (!key || came?.key !== key) return null;
  // Another device may be told of a moment later. It counts when it was before they came to this one.
  const others = lastSeen(visits, key, came.at, device, true);
  return others === null ? came.own : Math.max(others, came.own ?? 0);
}
