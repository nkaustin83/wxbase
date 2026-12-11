// Step 1.29: a phone's ask sheet. Nate's answer on phone-ask-box, Dec 7: "The box is a button. It names the scope and
// counts what I picked, like "Ask about Orders, spring, and 2 more". A press opens a sheet with every chip and its x, a
// field that grows with my words, the mic, and Ask." Kept here, outside any one draw, so the page's Ask on a card can
// open it, and the shell can close it when the rail or The work opens: one panel at a time.
import { useSyncExternalStore } from "react";
import { phoneNow } from "./phone";

let open = false;
const heard = new Set<() => void>();
const tell = () => {
  for (const f of heard) f();
};

export const askSheet = {
  get: (): boolean => open,
  show() {
    if (open) return;
    open = true;
    tell();
  },
  hide() {
    if (!open) return;
    open = false;
    tell();
  },
  watch(f: () => void) {
    heard.add(f);
    return () => {
      heard.delete(f);
    };
  },
};

/** Whether a phone's ask sheet is open, drawn again when it changes. */
export const useAskSheet = (): boolean => useSyncExternalStore(askSheet.watch, askSheet.get, () => false);

/** Takes a person to the ask box: on a phone its sheet opens, and on a desktop the box takes focus. */
export function toAsk() {
  if (phoneNow()) askSheet.show();
  else document.querySelector<HTMLInputElement>("[data-ask-box] input")?.focus();
}
