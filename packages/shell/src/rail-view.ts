// What the rail shows: its list, or Settings. Nate on Dec 7: "The rail stays. It will be important with other apps and is
// where settings will live." Kept here, outside any one draw, so Find anything can open Settings and the shell can show
// the rail for it, on a desktop with the rail hidden and on a phone with the rail closed.
import { useSyncExternalStore } from "react";

export type RailView = "rail" | "settings";

let view: RailView = "rail";
const heard = new Set<() => void>();
const showers = new Set<() => void>();

export const railView = {
  get: (): RailView => view,
  set(next: RailView) {
    if (view === next) return;
    view = next;
    for (const f of heard) f();
  },
  watch(f: () => void) {
    heard.add(f);
    return () => heard.delete(f);
  },
};

/** What the rail shows now, drawn again when it changes. */
export const useRailView = (): RailView => useSyncExternalStore(railView.watch, railView.get, () => "rail");

/** The shell hears this, and shows the rail so Settings can be seen. */
export function onShowRail(f: () => void) {
  showers.add(f);
  return () => {
    showers.delete(f);
  };
}

/** Opens Settings in the rail, from anywhere, like a Find result. */
export function showSettings() {
  railView.set("settings");
  for (const f of showers) f();
}
