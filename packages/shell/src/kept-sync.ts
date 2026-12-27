// Step 2.12: the rounds with the app's server. The page never waits on one. A change is sent a moment after it is made, and
// what the server knows is read when the page opens, when it is looked at again, when the network is back, and when the app
// says so. One round at a time. When one fails, what is owed stays on the device, the rail says so in words, and it is tried
// again, a little later each time.
import type { Asking, KeptAnswer, KeptEntry } from "@wxbase/contracts";
import { listens } from "./listens";
import type { KeptBook } from "./kept-book";

/** The door an app gives to its server, for what a person keeps. With none, it all stays on the device. */
export type KeptDoor = {
  /** All the server holds for this person: in this project, and what belongs to the person alone. */
  read: (asking: Asking) => Promise<KeptAnswer>;
  /** Keeps these, by the one rule, and answers as `read` does. */
  write: (asking: Asking, entries: readonly KeptEntry[]) => Promise<KeptAnswer>;
  /** Takes away all this person kept, in every project, and keeps the time of it. */
  forget: (asking: Asking) => Promise<KeptAnswer>;
  /** Tells the page that something changed on the server. It returns the way to stop. Left out, the page reads when it is looked at. */
  watch?: ((asking: Asking, tell: () => void) => () => void) | undefined;
  /** The id this device used for the person before they signed in, as for a visitor. */
  was?: string | undefined;
  /** True when the app's own server already holds this device's old copy of a kind, so it does not join again. */
  had?: ((kind: "pin" | "note") => boolean) | undefined;
};

/** Whether all that is kept is on the server. `late`: a round failed, and something here is still owed. */
export type KeptState = "kept" | "late";

const SOON_MS = 400;
const AGAIN_MS = [5_000, 15_000, 60_000] as const;

/** One project's part of the book, and who asks for it. */
type Desk = { asking: Asking; book: KeptBook };

/** `others`: the person's other projects that still owe the server something. They go in the same round. */
export function keptSync({ door, asking, book, others = () => [] }: Desk & { door: KeptDoor; others?: (() => readonly Desk[]) | undefined }) {
  const owes = () => book.owes() || others().length > 0;
  let state: KeptState = "kept";
  let busy = false;
  let more = false;
  let failed = 0;
  let over = false;
  /** Counts the forgettings, so an answer to something asked before one is known when it lands. */
  let forgettings = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** When the next round is due, so a change that can wait never puts one off that cannot. */
  let due = Number.POSITIVE_INFINITY;
  const heard = new Set<() => void>();
  const say = (next: KeptState) => {
    if (next === state) return;
    state = next;
    for (const f of heard) f();
  };
  const later = (ms: number) => {
    clearTimeout(timer);
    due = over ? Number.POSITIVE_INFINITY : Date.now() + ms;
    if (!over) timer = setTimeout(() => void round(), ms);
  };
  /** Sends what one project owes, or reads it, and takes the answer. One that answers, and does not keep what it was sent, has failed too: else the page would ask it again at once, for good. */
  async function exchange(d: Desk): Promise<void> {
    const sent = d.book.waiting();
    const before = forgettings;
    const answer = sent?.length ? await door.write(d.asking, sent) : await door.read(d.asking);
    // Step 2.24: the person forgot it all while this was out. What it brings is what they forgot, so it is not taken, and the
    // server is read again. Before, it all came back on the page and stood there until the page was looked at again.
    if (before !== forgettings) {
      more = true;
      return;
    }
    if (!d.book.take(answer, sent ?? [])) throw new Error("The app's server did not keep what it was sent.");
  }
  async function round(): Promise<void> {
    if (over) return;
    if (busy) {
      more = true;
      return;
    }
    clearTimeout(timer);
    due = Number.POSITIVE_INFINITY;
    busy = true;
    more = false;
    try {
      await exchange({ asking, book });
      for (const d of others()) await exchange(d);
      if (over) return;
      failed = 0;
      say("kept");
      // What joined, or changed while this round was out, goes in the next.
      if (owes()) more = true;
    } catch {
      if (over) return;
      say(owes() ? "late" : "kept");
      more = false;
      later(AGAIN_MS[Math.min(failed, AGAIN_MS.length - 1)] ?? 60_000);
      failed += 1;
    } finally {
      busy = false;
    }
    if (more) later(0);
  }
  return {
    /** Starts the rounds. It returns what ends them. */
    start() {
      over = false;
      void round();
      // Looked at again, it reads. Put away, it sends what still waits, since the tab may be closed next.
      const look = () => {
        if (document.visibilityState === "visible" || book.owes()) void round();
      };
      const back = () => void round();
      document.addEventListener("visibilitychange", look);
      window.addEventListener("online", back);
      window.addEventListener("focus", look);
      const stop = listens("what was kept elsewhere", () => door.watch?.(asking, back));
      return () => {
        over = true;
        clearTimeout(timer);
        // The person signs out, or goes to another project, right after a change: it goes now. If it cannot, it stays in the book.
        if (!busy && book.owes()) void exchange({ asking, book }).catch(() => undefined);
        document.removeEventListener("visibilitychange", look);
        window.removeEventListener("online", back);
        window.removeEventListener("focus", look);
        stop();
      };
    },
    /** Something changed here. It goes in a moment, with what else changes in it. One that can wait never holds up another. */
    soon: (ms: number = SOON_MS) => {
      if (Date.now() + ms < due) later(ms);
    },
    /** Forgets it all, on the server and here. Null when it is done, or why not, in words. */
    async forget(): Promise<string | null> {
      try {
        const answer = await door.forget(asking);
        forgettings += 1;
        book.forget(answer);
        say("kept");
        return null;
      } catch {
        return "Nothing was forgotten. The app did not answer. Try again.";
      }
    },
    state: () => state,
    watch(f: () => void) {
      heard.add(f);
      return () => void heard.delete(f);
    },
  };
}
export type KeptSync = ReturnType<typeof keptSync>;
/** What the rail says while something here is not on the server. */
export const KEPT_LATE = "Not saved to your account yet. It is kept on this device.";
