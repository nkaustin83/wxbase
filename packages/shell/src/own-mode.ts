// Step 2.45, row L1, by Nate's order of Dec 28: one light or dark across an app's pages from before WX and its WX pages. The app's own
// key in the browser's storage is the one truth. WX reads it, and a pick in Settings writes it. first-look.js reads it the same way
// before the first paint, and a test holds the two alike.
import type { OwnMode } from "@wxbase/tokens";
import type { KeyStore, ModeSetting, Settings, settingsStore } from "./settings";

/** The app's own light or dark. `start` is where a person starts when nothing is kept and the app has a word for the system. */
export function ownModeStore(store: KeyStore, own: OwnMode, start: ModeSetting) {
  return {
    key: own.key,
    read(): ModeSetting {
      try {
        const kept = store.getItem(own.key);
        if (kept === own.light) return "light";
        if (kept === own.dark) return "dark";
        return kept !== null || own.system === null ? "system" : start;
      } catch {
        return start;
      }
    },
    write(mode: ModeSetting) {
      const word = own[mode];
      if (word === null) store.removeItem(own.key);
      else store.setItem(own.key, word);
    },
  };
}
export type OwnModeStore = ReturnType<typeof ownModeStore>;

/** A person's settings on this device, where the app's own key says light or dark. */
export function withOwnMode(kept: ReturnType<typeof settingsStore>, own: OwnModeStore) {
  const read = (user: string): Settings => ({ ...kept.read(user), mode: own.read() });
  return {
    read,
    /** The person's own change. The app's key is written only when they changed the mode: it may hold a word WX does not know. */
    write(user: string, s: Settings) {
      if (own.read() !== s.mode) own.write(s.mode);
      kept.write(user, s);
    },
    /** What came from the app's server, for a person's other settings. Light or dark is this computer's own, so it stays. */
    take: (user: string, s: Settings) => kept.write(user, { ...s, mode: own.read() }),
    /** Keeps what the app's key says with the person's own settings, so it stays on the day the old pages go. */
    keep: (user: string) => kept.keepMode(user, own.read()),
  };
}
