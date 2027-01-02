import { breakpoints } from "@wxbase/tokens";
import { useSyncExternalStore } from "react";

// A phone's width, as the shell's frame reflows at it. Row S14. One place, so the floats, the menu, the notes, and the
// Brief all mean the same thing by a phone.

const PHONE = `(width < ${breakpoints.desk})`;
const watchPhone = (change: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", change);
  return () => m.removeEventListener("change", change);
};
/** True on a phone's width, now. For code that runs on a press, not while drawing. */
export const phoneNow = (): boolean => window.matchMedia(PHONE).matches;
/**
 * Step 2.24: whether the machine itself is a phone, as far as a page can tell: it is touched, and its screen is small. A narrow window on
 * a computer is no phone, and a phone held on its side still is.
 */
export const onPhone = (): boolean => window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) < Number.parseFloat(breakpoints.desk);
/** The same, for what is drawn: true on a phone however it is held. */
export const useOnPhone = () => useSyncExternalStore(watchPhone, onPhone, () => false);
/** True on a phone's width, and drawn again when that changes. */
export const usePhone = () => useSyncExternalStore(watchPhone, phoneNow, () => false);
