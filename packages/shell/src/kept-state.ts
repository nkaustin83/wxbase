import { useEffect, useState } from "react";
import type { AppStore } from "./kept-keys";

// Step 1.71, rows S8, S7a, and S28: one thing kept on the device that more than one tab may change, like the Brief's
// marks, the pins, and the notes. A change starts from what the device holds, not from what this tab last saw, so a tab
// never writes over another's. And a tab hears another's change at once. Nothing here talks to a network, row S10.

export type KeptThing<T> = { key: string; read: () => T; write: (value: T) => void };

/** What is kept, and a way to change it. `kept` is made once for the mount's life. */
export function useKept<T>(local: AppStore, kept: KeptThing<T>): [T, (change: (now: T) => T) => void] {
  const [value, setValue] = useState<T>(kept.read);
  const [change] = useState(() => (make: (now: T) => T) => {
    const now = kept.read();
    const next = make(now);
    if (next === now) return;
    kept.write(next);
    setValue(next);
  });
  useEffect(() => {
    // The key is null when a person clears the browser's storage.
    const on = (e: StorageEvent) => {
      if (e.key === null || local.own(e.key) === kept.key) setValue(kept.read());
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [local, kept]);
  return [value, change];
}
