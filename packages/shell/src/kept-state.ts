import { useEffect, useState } from "react";
import type { AppStore } from "./kept-keys";

// Step 1.71, rows S8, S7a, and S28: one thing kept on the device that more than one tab may change, like the Brief's
// marks, the pins, and the notes. A change starts from what the device holds, not from what this tab last saw, so a tab
// never writes over another's. And a tab hears another's change at once. Nothing here talks to a network, row S10. From step
// 2.12 a list may be followed, by what sends it to the app's own server: kept-here.ts.

/** How one list tells the server of a change here, and hears of one from there. */
export type Follow = { changed: (before: unknown, after: unknown) => void; listen: (f: () => void) => () => void };
export type KeptThing<T> = { key: string; read: () => T; write: (value: T) => void; follow?: Follow | undefined; /** Step 2.45: a key of the app's own that says a part of it, as the browser names it. */ also?: string | undefined };

/** What is kept, and a way to change it. `kept` is made once for the mount's life. */
export function useKept<T>(local: AppStore, kept: KeptThing<T>): [T, (change: (now: T) => T) => void] {
  const [value, setValue] = useState<T>(kept.read);
  const [change] = useState(() => (make: (now: T) => T) => {
    const now = kept.read();
    const next = make(now);
    if (next === now) return;
    kept.write(next);
    kept.follow?.changed(now, next);
    setValue(next);
  });
  useEffect(() => {
    // The key is null when a person clears the browser's storage.
    const on = (e: StorageEvent) => {
      if (e.key === null || local.own(e.key) === kept.key || e.key === kept.also) setValue(kept.read());
    };
    // Step 2.45: a page the browser brings back whole, as Back does, heard nothing while it was away.
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) setValue(kept.read());
    };
    window.addEventListener("storage", on);
    window.addEventListener("pageshow", back);
    const stop = kept.follow?.listen(() => setValue(kept.read()));
    return () => {
      window.removeEventListener("storage", on);
      window.removeEventListener("pageshow", back);
      stop?.();
    };
  }, [local, kept]);
  return [value, change];
}
