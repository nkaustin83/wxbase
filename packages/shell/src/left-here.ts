// Step 2.24, row S8: what stood open in this tab, so a reload brings it back: the pane and which of its tabs, the run a person
// followed, the draft that waited for their yes, and where the cursor was. The place itself is in the address, and how it was left is in
// places.ts. It stays in the tab. A new tab opens clean, Nate's pick on new-tab-place, and offers the last place instead.
import type { KeyStore } from "./settings";

/** Where a person was typing: the box, by the name its words are kept under, and what was picked in it. */
export type Cursor = { box: string; start: number; end: number };
export type LeftHere = {
  /** The address the page was at. Left out, it is for whatever the tab opens next. */
  at?: string;
  pane?: true;
  tab?: "kept";
  /** The run the pane followed. */
  run?: string;
  /** The draft in the pane that waited for a yes. It is there again when the agent still holds it. */
  proposal?: string;
  cursor?: Cursor;
};

export const hereKey = (user: string) => `wx.here.${user}`;
const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const cursorOf = (v: unknown): Cursor | null => {
  if (!v || typeof v !== "object") return null;
  const { box, start, end } = v as Record<string, unknown>;
  return typeof box === "string" && box && count(start) && count(end) ? { box, start: start as number, end: end as number } : null;
};
export function hereStore(tab: KeyStore) {
  return {
    /** Null: this tab has kept nothing yet, as a new one has not. */
    read(user: string): LeftHere | null {
      try {
        const v = JSON.parse(tab.getItem(hereKey(user)) ?? "null") as Record<string, unknown> | null;
        if (!v || typeof v !== "object" || Array.isArray(v)) return null;
        const cursor = cursorOf(v["cursor"]);
        return {
          ...(typeof v["at"] === "string" ? { at: v["at"] } : {}),
          ...(v["pane"] === true ? { pane: true as const } : {}),
          ...(v["tab"] === "kept" ? { tab: "kept" as const } : {}),
          ...(typeof v["run"] === "string" && v["run"] ? { run: v["run"] } : {}),
          ...(typeof v["proposal"] === "string" && v["proposal"] ? { proposal: v["proposal"] } : {}),
          ...(cursor ? { cursor } : {}),
        };
      } catch {
        return null;
      }
    },
    write(user: string, here: LeftHere) {
      try {
        tab.setItem(hereKey(user), JSON.stringify(here));
      } catch {
        // The tab has no room left. A reload brings back what was written last.
      }
    },
  };
}

/** The address of the page, as it is kept beside what stood open. */
export const addressNow = (): string => window.location.pathname + window.location.search;
/**
 * What comes back at an address. A reload finds it all. A tab that was sent to another address opens what that names, with nothing over
 * it, but a draft that waits for a yes still waits. Null: this tab has kept nothing.
 */
export function backAt(here: LeftHere | null, at: string): LeftHere | null {
  if (!here || here.at === undefined || here.at === at) return here;
  return here.proposal ? { proposal: here.proposal } : null;
}

type Box = HTMLInputElement | HTMLTextAreaElement;
const isBox = (el: Element | null): el is Box => el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement;
/** Where the cursor is now, when it is in a box whose words are kept. */
export function cursorNow(): Cursor | null {
  const el = document.activeElement;
  const box = isBox(el) ? el.dataset["wxWords"] : undefined;
  if (!isBox(el) || !box) return null;
  const start = el.selectionStart ?? el.value.length;
  return { box, start, end: el.selectionEnd ?? start };
}

/** What a person does that says where they want to be. After it, nothing moves the cursor for them. */
const THEIRS = ["pointerdown", "keydown", "touchstart"] as const;
/** How long a box may take to come back. One in a float waits for the app to answer. */
const BOX_MS = 10_000;
/** Puts the cursor back in its box, once that box is there. It gives back what stops the waiting. */
export function putCursorBack(at: Cursor): () => void {
  let over = false;
  const stop = () => {
    over = true;
    seen.disconnect();
    clearTimeout(timer);
    for (const t of THEIRS) window.removeEventListener(t, stop, true);
  };
  const look = () => {
    if (over) return;
    const el = [...document.querySelectorAll<HTMLElement>("[data-wx-words]")].find((x) => x.dataset["wxWords"] === at.box);
    if (!el || !isBox(el)) return;
    stop();
    el.focus({ preventScroll: true });
    el.setSelectionRange(Math.min(at.start, el.value.length), Math.min(at.end, el.value.length));
  };
  const seen = new MutationObserver(look);
  seen.observe(document.body, { subtree: true, childList: true });
  const timer = setTimeout(stop, BOX_MS);
  for (const t of THEIRS) window.addEventListener(t, stop, { capture: true, passive: true });
  look();
  return stop;
}
