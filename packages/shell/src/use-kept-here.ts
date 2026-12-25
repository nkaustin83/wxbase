// Step 2.12, rows S7a, S8, S25 and S28: what a person keeps, tied to the page. Nate's picks, Dec 23: "Find the app as you left
// it, anywhere" and "What I kept, and the tray". A hook of its own, so the mount's one large part stays as both compilers
// leave it, row P6.
import { createContext, use, useEffect, useState, useSyncExternalStore } from "react";
import { type KeptHere, keptHere, type KeptHereOptions, type KeptName } from "./kept-here";
import type { Follow } from "./kept-state";
import type { KeptDoor } from "./kept-sync";
import type { ProjectNow } from "./project";

const never = () => () => undefined;
const no = () => false;
/** One list's way to the server, or none when the app gives no door. */
export const followOf = (keep: KeptHere | null, name: KeptName): Follow | undefined => keep?.follow(name);

/**
 * Starts the rounds with the server. `late`: something here is not on the server, and a round failed.
 *
 * The project used last, on any device, is his pick for what opens. When only the server knows it, and the page chose a project
 * by itself, the page moves there once, and only if the person has pressed nothing yet.
 */
export function useKeptHere(door: KeptDoor | undefined, project: ProjectNow | null, make: () => Omit<KeptHereOptions, "door">): { keep: KeptHere | null; late: boolean } {
  const [keep] = useState(() => (door ? keptHere({ door, ...make() }) : null));
  useEffect(() => keep?.start(), [keep]);
  const late = useSyncExternalStore(keep ? keep.watch : never, keep ? keep.late : no, no);
  const [first] = useState(project);
  useEffect(() => {
    if (!keep || !first) return undefined;
    let theirs = !first.guessed;
    if (theirs) keep.used();
    // The one they used last here, which the app's server does not know of yet.
    const last = keep.last();
    if (!theirs && last && !last.sent && last.id !== first.id) return void first.instead(last.id);
    // Any press in this project makes it the one used last, even if another device used another one since.
    const press = () => {
      theirs = true;
      keep.used();
    };
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("keydown", press, true);
    const stop = keep.follow("last")?.listen(() => {
      const now = keep.last();
      if (!theirs && now && now.id !== first.id) first.instead(now.id);
    });
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("keydown", press, true);
      stop?.();
    };
  }, [keep, first]);
  return { keep, late };
}

/** What a part inside the mount may ask of what is kept. */
export const KeptContext = createContext<KeptHere | null>(null);
/**
 * Forgets all a person kept, in every project, on the app's server and on this device. Another device clears its own copy when it
 * next reads. It answers null when that is done, or why not, in words. Null in place of it: the app gave no door. The app draws the
 * button, on a page of its own inside the mount, and asks first, since it cannot be taken back.
 */
export function useForget(): (() => Promise<string | null>) | null {
  const keep = use(KeptContext);
  return keep ? keep.forget : null;
}
