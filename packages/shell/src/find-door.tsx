import type { Found, Ref, Search } from "@wxbase/contracts";
import { Button } from "@wxbase/ui";
import { useEffect, useSyncExternalStore } from "react";
import { LateWords, useLate } from "./late-part";
import { laterPart } from "./later-part";

// The way in to Find anything, row S27: the top bar's button, Ctrl K, and what the box is given. The box itself is find.tsx. It comes after
// the page's start, step 2.65, since a person sees it only once they ask for it.

/** Something a person kept, as Find lists it: the thing, where it is kept, and a line about it. */
export type Kept = { ref: Ref; where: string; line?: string };
/** A place to go, like Orders. */
/** A place Find goes to. also: hidden words that find it too, never shown, like the Channels place's, row S27. */
export type FindPlace = { id: string; label: string; go: () => void; also?: readonly string[] };

/** Step 2.24: a place the person was on last. `says`: on which device, and how long ago. */
export type FindLast = { id: string; label: string; says: (now: number) => string };

export type FindProps = {
  /** Step 2.24, Nate's pick on place-other-device: "The last place, and the last 20". They show before a word is typed. */
  last?: readonly FindLast[] | undefined;
  /** Goes to one of them, by its id. */
  onLast?: ((id: string) => void) | undefined;
  /** The app's name, for the line that says where Find is looking. */
  app: string;
  kept: readonly Kept[];
  places: readonly FindPlace[];
  /** The app's half, through the seam, for the person asking. The app shows only what they may see. */
  search: (ask: Search, signal: AbortSignal) => Promise<Found>;
  /** How much this person uses a thing, kept on the device, row S10. A tie goes to what is used more. */
  use?: (r: Ref) => number;
  /** Opens a thing as a float. `keep` says the box stays up. */
  open: (r: Ref, keep: boolean) => void;
  tray: { has: (r: Ref) => boolean; toggle: (r: Ref) => void };
  /** Puts the words in the ask box. Nothing sends until the person presses Enter there. */
  ask: (words: string) => void;
  /** How many of each kind the app sends at first. */
  per?: number;
  /**
   * Row S7e, Nate's pick on channel-more-ways, Dec 5: Shift Enter opens a result's float on its channel, and closes the
   * box. A thing with no channel opens as Enter opens it. at: a line the app found by its words, row S27, so its channel
   * opens at that line. keep: the box stays up, as Ctrl Enter keeps it.
   */
  talk?: { has: (r: Ref) => boolean; open: (r: Ref, at?: { line: string; keep: boolean }) => void } | undefined;
};

// Whether the box is open. One box for the shell, so the top bar's button and Ctrl K reach the same one.
/** `early`: letters typed after Find was asked for and before its box was here. They are in the box when it comes. */
const box = { open: false, early: "", watchers: new Set<() => void>() };
const tell = (open: boolean) => {
  if (box.open === open) return;
  box.open = open;
  for (const w of box.watchers) w();
};
export const watchFind = (w: () => void) => {
  box.watchers.add(w);
  return () => {
    box.watchers.delete(w);
  };
};
/** Opens Find anything. */
export const showFind = () => tell(true);
export const hideFind = () => tell(false);

// The words stay for the tab, so Find opens again on the list it showed.
const WORDS = "wx.find.words";
export const readWords = () => {
  try {
    return window.sessionStorage.getItem(WORDS) ?? "";
  } catch {
    return "";
  }
};
export const keepWords = (w: string) => {
  try {
    window.sessionStorage.setItem(WORDS, w);
  } catch {
    // A browser that keeps nothing still finds.
  }
};

/** Whether Find is open. */
export const findIsOpen = () => box.open;
/** What was typed before the box was here. */
export const typedEarly = () => box.early;

/** The top bar's way in. On a phone too. Its height is the top bar's words, so the top bar never grows, row S19. */
export function FindButton() {
  return (
    // On a phone its width is set, not drawn from its words, so a look's type never moves the top row. Row L2.
    <Button tone="quiet" data-find-open="" aria-keyshortcuts="Control+K" aria-label="Find anything" onClick={showFind} className="h-[calc(var(--wx-text-sm)*var(--wx-leading))] shrink-0 max-desk:w-[calc(var(--wx-text-sm)*5)] max-desk:justify-center">
      <span aria-hidden="true">⌕</span>
      {/* Nate's Dec 7 handoff: a phone's top row holds the places, so its door to Find is one word. */}
      <span>
        Find<span className="max-desk:hidden"> anything</span>
      </span>
    </Button>
  );
}

/** Ctrl K, or the Command key on a Mac. */
export const asksFind = (e: globalThis.KeyboardEvent) => (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K");

/**
 * Find anything. Until its box is here, Ctrl K still asks for it, and what a person types then goes into the box once it comes: a letter
 * must not be lost, and must not do what that key does on the page.
 */
export function FindAnything(props: FindProps) {
  const late = useLate(laterPart, false);
  const open = useSyncExternalStore(watchFind, findIsOpen, () => false);
  const here = late.part !== null;
  useEffect(() => {
    if (here) return;
    const early = (e: globalThis.KeyboardEvent) => {
      if (asksFind(e)) showFind();
      else if (!box.open || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      else if (e.key === "Escape") hideFind();
      else if (laterPart.now().failed) return;
      // Enter waits for the box: here it would press whatever has the focus.
      else if (e.key.length === 1) box.early += e.key;
      else if (e.key !== "Enter") return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", early, true);
    return () => window.removeEventListener("keydown", early, true);
  }, [here]);
  useEffect(() => {
    if (open) laterPart.get();
    else box.early = "";
  }, [open]);
  if (late.part) return <late.part.FindBox {...props} />;
  if (!open) return null;
  return (
    <div data-find-late={late.failed ? "failed" : "coming"} role="status" className="pointer-events-auto fixed inset-x-0 top-[calc(var(--wx-space-7)*2)] z-60 mx-auto grid w-[min(calc(100%-var(--wx-space-4)*2),var(--wx-reading))] justify-items-start gap-2 rounded-lg border border-border-2 bg-surface p-3 text-text shadow-lifted">
      <LateWords late={late} coming="Opening Find anything." failed="Find anything could not be shown. A piece of the page did not load." still="Find anything still could not be shown. A reload gets a fresh page." />
      <Button tone="quiet" edge="start" onClick={hideFind}>
        Close
      </Button>
    </div>
  );
}
