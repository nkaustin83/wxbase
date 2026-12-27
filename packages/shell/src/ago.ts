// Step 2.24: how long ago, kept true while a page stands open. One clock for the page, which runs only while something reads it.
import { useSyncExternalStore } from "react";

const STEP = 15_000;
/** The time all of them read. It moves on every 15 seconds, and when a new one begins to read, so none starts from an old one. */
let now = Date.now();
const heard = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
const tell = () => {
  now = Date.now();
  for (const f of heard) f();
};
const watch = (f: () => void) => {
  heard.add(f);
  now = Date.now();
  if (heard.size === 1) {
    timer = setInterval(tell, STEP);
    document.addEventListener("visibilitychange", tell);
  }
  return () => {
    heard.delete(f);
    if (heard.size) return;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", tell);
  };
};
const nowIs = () => now;
/** The time to say how long ago from. */
export const useNow = (): number => useSyncExternalStore(watch, nowIs, nowIs);
